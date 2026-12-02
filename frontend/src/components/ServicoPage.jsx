import { useEffect } from 'react';
import { Link, Navigate } from 'react-router-dom';
import Footer from './Footer';
import {
  getServico, getBlocos, getLinksRelacionados, whatsappLink,
  FAQ_TITULO, CTA_WHATSAPP, CTA_FORMULARIO, LINKS_TITULO,
} from '../config/servicos';

// Página de serviço (SEO local). Todo o texto vem de src/config/servicos.js, o mesmo arquivo que
// scripts/seo-pages.mjs usa para gravar o HTML estático desta rota. Title/description/canonical: RouteMeta + seo.js.

const WppIcon = () => (
  <svg viewBox="0 0 24 24" width="20" height="20" fill="currentColor" aria-hidden="true">
    <path d="M.057 24l1.687-6.163a11.867 11.867 0 01-1.587-5.946C.16 5.335 5.495 0 12.05 0a11.82 11.82 0 018.413 3.488 11.82 11.82 0 013.48 8.414c-.003 6.557-5.338 11.892-11.893 11.892a11.9 11.9 0 01-5.688-1.448L.057 24zm6.597-3.807c1.676.995 3.276 1.591 5.392 1.592 5.448 0 9.886-4.434 9.889-9.885.002-5.462-4.415-9.89-9.881-9.892-5.452 0-9.887 4.434-9.889 9.884a9.86 9.86 0 001.51 5.26l-.999 3.648 3.978-1.207zm11.387-5.464c-.074-.124-.272-.198-.57-.347-.297-.149-1.758-.868-2.031-.967-.272-.099-.47-.149-.669.149-.198.297-.768.967-.941 1.165-.173.198-.347.223-.644.074-.297-.149-1.255-.462-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.297-.347.446-.521.151-.172.2-.296.3-.495.099-.198.05-.372-.025-.521-.075-.148-.669-1.611-.916-2.206-.242-.579-.487-.501-.669-.51l-.57-.01c-.198 0-.52.074-.792.372s-1.04 1.016-1.04 2.479 1.065 2.876 1.213 3.074c.149.198 2.095 3.2 5.076 4.487.71.306 1.263.489 1.694.626.712.226 1.36.194 1.872.118.571-.085 1.758-.719 2.006-1.413.248-.695.248-1.29.173-1.414z" />
  </svg>
);

const ServicoPage = ({ slug }) => {
  const servico = getServico(slug);

  useEffect(() => {
    window.scrollTo(0, 0);
  }, [slug]);

  if (!servico) return <Navigate to="/" replace />;

  const wpp = whatsappLink(servico.whatsappMsg);
  const blocos = getBlocos(servico);
  const relacionados = getLinksRelacionados(slug);

  return (
    <div className="srv-page">
      <header className="srv-hero">
        <div className="srv-hero-bg" />
        <div className="srv-wrap">
          <span className="eyebrow">Kairós Centro Automotivo · Goiânia</span>
          <h1 className="srv-h1">{servico.h1}</h1>
          <p className="srv-lead">{servico.lead}</p>
          <div className="srv-actions">
            <a className="btn" href={wpp} target="_blank" rel="noreferrer"><WppIcon /> {CTA_WHATSAPP}</a>
            <Link className="btn-ghost" to="/#orcamento">{CTA_FORMULARIO}</Link>
          </div>
        </div>
      </header>

      <main className="srv-main">
        <div className="srv-wrap">
          {blocos.map((b, i) => {
            if (b.tipo === 'h2') return <h2 key={i} className="srv-h2">{b.texto}</h2>;
            if (b.tipo === 'p') return <p key={i} className="srv-p">{b.texto}</p>;
            return <ul key={i} className="srv-ul">{b.itens.map((item) => <li key={item}>{item}</li>)}</ul>;
          })}

          <div className="srv-cta">
            <a className="btn" href={wpp} target="_blank" rel="noreferrer"><WppIcon /> {CTA_WHATSAPP}</a>
            <Link className="btn-ghost" to="/#orcamento">{CTA_FORMULARIO}</Link>
          </div>

          <h2 className="srv-h2">{FAQ_TITULO}</h2>
          <div className="srv-faq">
            {servico.faq.map((f) => (
              <div key={f.q} className="srv-faq-item">
                <h3>{f.q}</h3>
                <p>{f.a}</p>
              </div>
            ))}
          </div>

          <nav aria-label={LINKS_TITULO}>
            <h2 className="srv-h2">{LINKS_TITULO}</h2>
            <ul className="srv-links">
              {relacionados.map((l) => (
                <li key={l.href}><Link to={l.href}>{l.label} <span aria-hidden="true">›</span></Link></li>
              ))}
            </ul>
          </nav>
        </div>
      </main>

      <Footer theme="dark" />

      <style>{`
        .srv-page { min-height: 100vh; display: flex; flex-direction: column; background: var(--bg-primary); }
        .srv-wrap { width: 100%; max-width: 820px; margin: 0 auto; padding: 0 24px; }
        .srv-hero { position: relative; overflow: hidden; padding: 140px 0 60px; border-bottom: 1px solid var(--hairline); }
        .srv-hero-bg {
          position: absolute; inset: 0; z-index: 0; pointer-events: none;
          background: radial-gradient(900px 500px at 85% 0%, rgba(174, 13, 5, 0.22), transparent 60%), linear-gradient(180deg, #101014 0%, #0c0c0c 100%);
        }
        .srv-hero .srv-wrap { position: relative; z-index: 1; }
        .srv-h1 {
          font-family: 'Archivo', sans-serif; font-weight: 900; text-transform: uppercase;
          font-size: clamp(2rem, 5.5vw, 3.2rem); line-height: 1.08; margin-bottom: 18px; overflow-wrap: anywhere;
        }
        .srv-lead { color: var(--text-muted); font-size: 1.08rem; max-width: 640px; margin-bottom: 30px; }
        .srv-actions, .srv-cta { display: flex; flex-wrap: wrap; gap: 14px; }
        .srv-actions .btn, .srv-actions .btn-ghost, .srv-cta .btn, .srv-cta .btn-ghost { text-align: center; }
        .srv-main { flex: 1; padding: 56px 0 90px; }
        .srv-h2 {
          display: flex; align-items: center; gap: 12px; margin: 44px 0 16px;
          font-family: 'Archivo', sans-serif; font-weight: 800; font-size: 1.3rem; line-height: 1.2;
          text-transform: uppercase; letter-spacing: 0.3px;
        }
        .srv-h2::before { content: ''; width: 4px; height: 1.1em; background: var(--accent-color); border-radius: 2px; flex-shrink: 0; }
        .srv-main .srv-wrap > .srv-h2:first-child { margin-top: 0; }
        .srv-p { color: #c9cbcb; margin-bottom: 14px; }
        .srv-ul { list-style: none; margin: 4px 0 14px; display: grid; gap: 10px; }
        .srv-ul li { position: relative; padding: 12px 16px 12px 40px; background: var(--bg-elev); border: 1px solid var(--hairline); border-radius: 10px; color: #d5d7d7; }
        .srv-ul li::before { content: ''; position: absolute; left: 16px; top: 1.15em; width: 10px; height: 10px; border-radius: 2px; background: var(--accent-color); transform: rotate(45deg) scale(0.8); }
        .srv-cta { margin: 40px 0 6px; padding: 24px; border-radius: 14px; background: var(--accent-soft); border: 1px solid rgba(174, 13, 5, 0.35); }
        .srv-faq { display: grid; gap: 12px; }
        .srv-faq-item { padding: 18px 20px; background: var(--bg-elev); border: 1px solid var(--hairline); border-radius: 12px; }
        .srv-faq-item h3 { font-family: 'Inter', sans-serif; font-weight: 700; font-size: 1.02rem; line-height: 1.35; letter-spacing: 0; margin-bottom: 8px; }
        .srv-faq-item p { color: var(--text-muted); font-size: 0.95rem; }
        .srv-links { list-style: none; display: grid; grid-template-columns: repeat(auto-fit, minmax(200px, 1fr)); gap: 12px; }
        .srv-links a {
          display: flex; justify-content: space-between; gap: 10px; padding: 14px 16px; color: #fff; font-weight: 600;
          background: var(--bg-elev); border: 1px solid var(--hairline); border-radius: 10px; transition: border-color .2s, color .2s;
        }
        .srv-links a:hover { border-color: var(--accent-color); color: var(--accent-color); }
        @media (max-width: 520px) {
          .srv-hero { padding: 116px 0 44px; }
          .srv-actions .btn, .srv-actions .btn-ghost, .srv-cta .btn, .srv-cta .btn-ghost { width: 100%; }
          .srv-cta { padding: 18px; }
        }
      `}</style>
    </div>
  );
};

export default ServicoPage;
