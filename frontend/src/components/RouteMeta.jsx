import { useEffect } from 'react';
import { useLocation } from 'react-router-dom';
import { getRouteMeta } from '../config/seo';

// Garante um elemento <meta>/<link> no head e devolve ele.
function ensureHeadTag(selector, tag, attrs) {
  let el = document.head.querySelector(selector);
  if (!el) {
    el = document.createElement(tag);
    Object.entries(attrs).forEach(([k, v]) => el.setAttribute(k, v));
    document.head.appendChild(el);
  }
  return el;
}

function setMeta(selector, attrs, content) {
  ensureHeadTag(selector, 'meta', attrs).setAttribute('content', content);
}

/**
 * Atualiza title, description, canonical, og:* e robots conforme a rota atual.
 * Montado uma única vez dentro do Router; não renderiza nada.
 * Os textos vêm de src/config/seo.js (o mesmo módulo que gera os HTMLs estáticos no build).
 */
const RouteMeta = () => {
  const { pathname } = useLocation();

  useEffect(() => {
    const meta = getRouteMeta(pathname);

    document.title = meta.title;
    setMeta('meta[name="description"]', { name: 'description' }, meta.description);
    ensureHeadTag('link[rel="canonical"]', 'link', { rel: 'canonical' }).setAttribute('href', meta.canonical);
    setMeta('meta[property="og:title"]', { property: 'og:title' }, meta.title);
    setMeta('meta[property="og:description"]', { property: 'og:description' }, meta.description);
    setMeta('meta[property="og:url"]', { property: 'og:url' }, meta.canonical);

    const robots = document.head.querySelector('meta[name="robots"]');
    if (meta.robots) {
      setMeta('meta[name="robots"]', { name: 'robots' }, meta.robots);
    } else if (robots) {
      robots.remove();
    }
  }, [pathname]);

  return null;
};

export default RouteMeta;
