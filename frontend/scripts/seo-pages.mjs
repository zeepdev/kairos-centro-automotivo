// Roda depois do `vite build` (ver "build" no package.json).
//  1) Gera dist/<slug>.html para cada rota pública que não é a home (revisoes.html, revisoes-basica.html, ...)
//     a partir de dist/index.html, com title, description, canonical e og:* próprios e sem o preload da imagem do hero.
//  2) Reaplica os metadados da home em dist/index.html (assim o seo.js é a fonte única de verdade).
//  3) Gera dist/sitemap.xml com as rotas públicas (domínio www) e lastmod = data do build.
// Os metadados vêm de src/config/seo.js, o mesmo módulo usado pelo RouteMeta.jsx.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { PUBLIC_ROUTES, SITE_URL, canonicalUrl, routeFile } from '../src/config/seo.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const dist = path.join(root, 'dist');
const indexPath = path.join(dist, 'index.html');

if (!fs.existsSync(indexPath)) {
  console.error(`[seo-pages] ${indexPath} não existe. Rode "vite build" antes.`);
  process.exit(1);
}

const baseHtml = fs.readFileSync(indexPath, 'utf8');

const escapeAttr = (s) =>
  s.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const escapeText = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

// Troca exatamente um trecho; falha o build se o trecho não existir (evita página sem SEO em silêncio).
function replaceTag(html, regex, replacement, label) {
  if (!regex.test(html)) {
    throw new Error(`[seo-pages] tag não encontrada no index.html: ${label}`);
  }
  // função como replacer: "R$ 799" não pode virar padrão especial de String.replace
  return html.replace(regex, () => replacement);
}

function applyMeta(html, route) {
  const canonical = canonicalUrl(route.path);
  let out = html;
  out = replaceTag(out, /<title>[\s\S]*?<\/title>/, `<title>${escapeText(route.title)}</title>`, '<title>');
  out = replaceTag(out, /<meta\s+name="description"\s+content="[^"]*"\s*\/?>/,
    `<meta name="description" content="${escapeAttr(route.description)}" />`, 'meta description');
  out = replaceTag(out, /<link\s+rel="canonical"\s+href="[^"]*"\s*\/?>/,
    `<link rel="canonical" href="${canonical}" />`, 'link canonical');
  out = replaceTag(out, /<meta\s+property="og:title"\s+content="[^"]*"\s*\/?>/,
    `<meta property="og:title" content="${escapeAttr(route.title)}" />`, 'og:title');
  out = replaceTag(out, /<meta\s+property="og:description"\s+content="[^"]*"\s*\/?>/,
    `<meta property="og:description" content="${escapeAttr(route.description)}" />`, 'og:description');
  out = replaceTag(out, /<meta\s+property="og:url"\s+content="[^"]*"\s*\/?>/,
    `<meta property="og:url" content="${canonical}" />`, 'og:url');
  return out;
}

// Preload da imagem LCP é só da home: tira o link (e o comentário que o antecede) das outras rotas.
function removeHeroPreload(html) {
  const re = /[ \t]*<!--\s*Imagem LCP[\s\S]*?-->\s*<link\b[^>]*\brel="preload"[^>]*\bas="image"[^>]*>[ \t]*\r?\n?/;
  if (!re.test(html)) {
    throw new Error('[seo-pages] preload da imagem do hero não encontrado no index.html');
  }
  const out = html.replace(re, '');
  if (/\brel="preload"[^>]*\bas="image"/.test(out)) {
    throw new Error('[seo-pages] ainda sobrou um preload de imagem após a remoção');
  }
  return out;
}

const generated = [];

// 1) HTML por rota pública (exceto home)
for (const route of PUBLIC_ROUTES) {
  if (route.path === '/') continue;
  const html = removeHeroPreload(applyMeta(baseHtml, route));
  const file = routeFile(route.path);
  fs.writeFileSync(path.join(dist, file), html);
  generated.push(file);
}

// 2) Home: reaplica title/description/canonical/og:* vindos do seo.js
const home = PUBLIC_ROUTES.find((r) => r.path === '/');
fs.writeFileSync(indexPath, applyMeta(baseHtml, home));

// 3) sitemap.xml
const lastmod = new Date().toISOString().slice(0, 10);
const urls = PUBLIC_ROUTES.map(
  (r) => `  <url>\n    <loc>${escapeText(canonicalUrl(r.path))}</loc>\n    <lastmod>${lastmod}</lastmod>\n  </url>`,
).join('\n');
const sitemap = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls}\n</urlset>\n`;
fs.writeFileSync(path.join(dist, 'sitemap.xml'), sitemap);

console.log(`[seo-pages] ${SITE_URL}`);
console.log(`[seo-pages] HTML por rota: ${generated.join(', ')}`);
console.log(`[seo-pages] sitemap.xml: ${PUBLIC_ROUTES.length} URLs, lastmod ${lastmod}`);
