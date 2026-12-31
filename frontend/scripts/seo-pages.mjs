// Roda depois do `vite build` (ver "build" no package.json).
//  1) Gera dist/<slug>.html para cada rota pública que não é a home (revisoes.html, revisoes-basica.html, ...)
//     a partir de dist/index.html, com title, description, canonical e og:* próprios e sem o preload da imagem do hero.
//  2) Reaplica os metadados da home em dist/index.html (assim o seo.js é a fonte única de verdade) e grava nela
//     o texto do topo e os links dos serviços. Gera também dist/app.html, com o #root vazio, para as rotas de
//     login e painel (ver vercel.json): sem ele, a home apareceria por um instante antes do painel.
//  3) Gera dist/sitemap.xml com as rotas públicas (domínio www) e lastmod = data do build.
// Os metadados vêm de src/config/seo.js, o mesmo módulo usado pelo RouteMeta.jsx.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { PUBLIC_ROUTES, SITE_URL, canonicalUrl, routeFile } from '../src/config/seo.js';
import { OFICINA } from '../src/config/oficina.js';
import {
  SERVICOS, SERVICOS_HOME, servicoPath, getBlocos, getLinksRelacionados, buildJsonLd, whatsappLink,
  FAQ_TITULO, CTA_WHATSAPP, CTA_FORMULARIO, LINKS_TITULO,
} from '../src/config/servicos.js';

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

// Conteúdo estático das páginas de serviço: mesmo H1, parágrafos, listas e FAQ que o ServicoPage.jsx
// renderiza (ambos leem src/config/servicos.js). O React substitui o conteúdo do #root ao montar.
function renderServicoHtml(servico) {
  const out = [];
  out.push('<main style="max-width:820px;margin:0 auto;padding:120px 24px 60px;line-height:1.6">');
  out.push(`<h1>${escapeText(servico.h1)}</h1>`);
  out.push(`<p>${escapeText(servico.lead)}</p>`);
  out.push(`<p><a href="${escapeAttr(whatsappLink(servico.whatsappMsg))}">${escapeText(CTA_WHATSAPP)}</a> | <a href="/#orcamento">${escapeText(CTA_FORMULARIO)}</a></p>`);
  for (const b of getBlocos(servico)) {
    if (b.tipo === 'h2') out.push(`<h2>${escapeText(b.texto)}</h2>`);
    else if (b.tipo === 'p') out.push(`<p>${escapeText(b.texto)}</p>`);
    else if (b.tipo === 'ul') out.push(`<ul>${b.itens.map((i) => `<li>${escapeText(i)}</li>`).join('')}</ul>`);
  }
  out.push(`<h2>${escapeText(FAQ_TITULO)}</h2>`);
  for (const f of servico.faq) {
    out.push(`<h3>${escapeText(f.q)}</h3>`);
    out.push(`<p>${escapeText(f.a)}</p>`);
  }
  out.push(`<nav aria-label="${escapeAttr(LINKS_TITULO)}"><h2>${escapeText(LINKS_TITULO)}</h2><ul>`);
  for (const l of getLinksRelacionados(servico.slug)) {
    out.push(`<li><a href="${escapeAttr(l.href)}">${escapeText(l.label)}</a></li>`);
  }
  out.push('</ul></nav>');
  out.push('</main>');
  return out.join('\n');
}

// JSON-LD (Service + BreadcrumbList + FAQPage) antes de </head>. "<" escapado para não fechar o <script>.
function renderJsonLd(servico) {
  return buildJsonLd(servico)
    .map((obj) => `    <script type="application/ld+json">\n${JSON.stringify(obj, null, 2).replace(/</g, '\\u003c')}\n    </script>\n`)
    .join('');
}

function applyServico(html, servico) {
  const rootRe = /<div id="root"><\/div>/;
  if (!rootRe.test(html)) throw new Error('[seo-pages] <div id="root"></div> não encontrado no index.html');
  if (!/<\/head>/.test(html)) throw new Error('[seo-pages] </head> não encontrado no index.html');
  let out = html.replace(rootRe, () => `<div id="root">\n${renderServicoHtml(servico)}\n</div>`);
  out = out.replace(/<\/head>/, () => `${renderJsonLd(servico)}  </head>`);
  return out;
}

// Conteúdo estático da home: o texto do Hero.jsx e os cards do Services.jsx, com as mesmas classes do CSS
// (o topo já aparece no lugar certo antes de o React montar). Se mudar o texto do Hero.jsx, mude aqui também.
function renderHomeHtml() {
  const cards = SERVICOS_HOME.map(
    (s) => `<li><h3><a href="${escapeAttr(s.to)}">${escapeText(s.title)}</a></h3><p>${escapeText(s.desc)}</p></li>`,
  ).join('\n');
  return `<main>
<section class="hero hero-v2"><div class="hero-bg"></div><div class="container hero-grid"><div class="hero-text">
<span class="eyebrow">${escapeText(OFICINA.nomeCurto)} · Oficina mecânica em Goiânia</span>
<h1>Cuidado que<br />você sente.<br /> <span class="accent">Confiança que<br />você merece.</span></h1>
<p>Serviços automotivos com excelência, tecnologia e honestidade para garantir segurança e performance em cada km.</p>
<div class="hero-cta"><a href="${escapeAttr(whatsappLink())}" class="btn">Fale no WhatsApp</a></div>
</div></div></section>
<section class="container"><h2 class="section-title">Soluções completas para o seu veículo</h2>
<ul>
${cards}
</ul>
<p>${escapeText(OFICINA.endereco)}. Atendimento de ${escapeText(OFICINA.horario)}. Telefone ${escapeText(OFICINA.telefone)}.</p>
</section>
</main>`;
}

const generated = [];

// 1) HTML por rota pública (exceto home)
for (const route of PUBLIC_ROUTES) {
  if (route.path === '/') continue;
  let html = removeHeroPreload(applyMeta(baseHtml, route));
  const servico = SERVICOS.find((s) => servicoPath(s.slug) === route.path);
  if (servico) html = applyServico(html, servico);
  const file = routeFile(route.path);
  fs.writeFileSync(path.join(dist, file), html);
  generated.push(file);
}

// 2) Home: reaplica title/description/canonical/og:* vindos do seo.js
const home = PUBLIC_ROUTES.find((r) => r.path === '/');
const homeHtml = applyMeta(baseHtml, home);
if (!homeHtml.includes('<div id="root"></div>')) throw new Error('[seo-pages] #root vazio não encontrado no index.html');
fs.writeFileSync(path.join(dist, 'app.html'), homeHtml);
fs.writeFileSync(indexPath, homeHtml.replace('<div id="root"></div>', () => `<div id="root">\n${renderHomeHtml()}\n</div>`));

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
