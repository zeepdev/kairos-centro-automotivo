// Metadados de SEO por rota. Fonte única de verdade:
//  - src/components/RouteMeta.jsx (atualiza o <head> na navegação client-side)
//  - scripts/seo-pages.mjs (gera dist/<slug>.html e dist/sitemap.xml depois do vite build)
// Este módulo é JS puro (sem JSX/import de assets) para poder rodar também no Node.
// Dados da empresa (nome, URL) vêm de oficina.js.
import { OFICINA } from './oficina.js';
import { SERVICOS, servicoPath } from './servicos.js';

export const SITE_URL = OFICINA.siteUrl.replace(/\/+$/, '');
export const SITE_NAME = OFICINA.nome;
export const OG_IMAGE_URL = `${SITE_URL}/images/kairos/og-kairos.jpg`;
export const ROBOTS_NOINDEX = 'noindex, nofollow';

const HOME_TITLE = `${SITE_NAME} | Oficina Mecânica em Goiânia`;
const HOME_DESCRIPTION =
  'Oficina mecânica em Goiânia (Setor Urias Magalhães): troca de óleo, suspensão, alinhamento e balanceamento, freios e revisão. Orçamento pelo WhatsApp.';

// Rotas públicas e indexáveis (entram no sitemap e ganham HTML estático no build).
// Nome e preço das revisões espelham Revisoes.jsx / RevisaoDetalhes.jsx.
export const PUBLIC_ROUTES = [
  {
    path: '/',
    title: HOME_TITLE,
    description: HOME_DESCRIPTION,
  },
  // Páginas de serviço (textos em servicos.js; o build grava o conteúdo estático delas).
  ...SERVICOS.map((s) => ({ path: servicoPath(s.slug), title: s.title, description: s.description })),
  {
    path: '/revisoes',
    title: `Pacotes de Revisão Automotiva | ${SITE_NAME}`,
    description:
      'Pacotes de revisão da Kairós em Goiânia: Revisão Básica por R$ 799,00 e Revisão Premium por R$ 1.799,00, com parcelamento em até 5x. Peça seu orçamento.',
  },
  {
    path: '/revisoes/basica',
    title: `Revisão Básica por R$ 799,00 | ${SITE_NAME}`,
    description:
      'Revisão Básica em Goiânia por R$ 799,00 (ou 5x de R$ 159,80): troca de óleo e filtros, diagnóstico eletrônico, inspeções e higienização do ar condicionado.',
  },
  {
    path: '/revisoes/premium',
    title: `Revisão Premium por R$ 1.799,00 | ${SITE_NAME}`,
    description:
      'Revisão Premium em Goiânia por R$ 1.799,00 (ou 5x de R$ 359,80): óleo, filtros, fluido de freio, alinhamento e balanceamento, lavada técnica e diagnóstico.',
  },
  {
    path: '/cafe-com-graxa',
    title: `Café com Graxa: mecânica para mulheres | ${SITE_NAME}`,
    description:
      'Café com Graxa, evento da Kairós Centro Automotivo: encontro prático e dinâmico, exclusivo para mulheres, para entender a mecânica do carro sem jargões.',
  },
];

// Rotas privadas ou de autenticação: noindex (e Disallow em public/robots.txt).
const PRIVATE_TITLES = {
  '/admin': 'Painel Administrativo',
  '/fluxo-de-caixa': 'Painel Administrativo',
  '/fluxo_caixa': 'Painel Administrativo',
  '/caixa': 'Painel Administrativo',
  '/extrato': 'Painel Administrativo',
  '/lancamentos': 'Painel Administrativo',
  '/tv': 'Painel TV',
  '/cliente': 'Área do Cliente',
  '/login': 'Entrar',
  '/cadastro': 'Criar conta',
  '/esqueci-senha': 'Recuperar senha',
  '/reset-password': 'Redefinir senha',
  '/completar-cadastro': 'Completar cadastro',
};
export const PRIVATE_PATHS = Object.keys(PRIVATE_TITLES);

/** Remove barras finais ('/revisoes/' -> '/revisoes'; '' -> '/'). */
export function normalizePath(pathname) {
  return (pathname || '/').replace(/\/+$/, '') || '/';
}

/** URL canônica absoluta (domínio www + pathname, sem query/hash). */
export function canonicalUrl(pathname) {
  const p = normalizePath(pathname);
  return p === '/' ? `${SITE_URL}/` : `${SITE_URL}${p}`;
}

/** Nome do arquivo estático gerado no build: '/revisoes/basica' -> 'revisoes-basica.html'. */
export function routeFile(pathname) {
  const p = normalizePath(pathname);
  return p === '/' ? 'index.html' : `${p.slice(1).replace(/\//g, '-')}.html`;
}

/**
 * Metadados de uma rota. Rotas desconhecidas caem na home
 * (o App redireciona para "/" de qualquer forma).
 * Retorna { path, title, description, canonical, robots } — robots é null nas públicas.
 */
export function getRouteMeta(pathname) {
  const path = normalizePath(pathname);
  const pub = PUBLIC_ROUTES.find((r) => r.path === path);
  if (pub) {
    return { ...pub, canonical: canonicalUrl(path), robots: null };
  }
  if (PRIVATE_TITLES[path]) {
    return {
      path,
      title: `${PRIVATE_TITLES[path]} | ${SITE_NAME}`,
      description: HOME_DESCRIPTION,
      canonical: canonicalUrl(path),
      robots: ROBOTS_NOINDEX,
    };
  }
  const home = PUBLIC_ROUTES[0];
  return { ...home, canonical: canonicalUrl('/'), robots: null };
}
