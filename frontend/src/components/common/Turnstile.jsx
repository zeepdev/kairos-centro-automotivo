import { forwardRef, useEffect, useImperativeHandle, useRef, useState } from 'react';

export const TURNSTILE_SITE_KEY =
  import.meta.env.VITE_TURNSTILE_SITE_KEY || '0x4AAAAAAGcoseS9Qk2xat7f';

const SCRIPT_SRC = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';
let scriptPromise = null;
const MAX_AUTO_RESETS = 3;

const loadScript = () => {
  if (typeof window === 'undefined') return Promise.reject(new Error('no window'));
  if (window.turnstile) return Promise.resolve(window.turnstile);
  if (!scriptPromise) {
    scriptPromise = new Promise((resolve, reject) => {
      const s = document.createElement('script');
      s.src = SCRIPT_SRC;
      s.async = true;
      s.defer = true;
      s.onload = () => resolve(window.turnstile);
      s.onerror = () => {
        scriptPromise = null;
        reject(new Error('Falha ao carregar Turnstile'));
      };
      document.head.appendChild(s);
    });
  }
  return scriptPromise;
};

/**
 * Widget Cloudflare Turnstile.
 * Props: onToken(token|null), theme ('dark'|'light'|'auto').
 * Ref: reset() limpa o token e renderiza novo desafio (token e de uso unico).
 */
const Turnstile = forwardRef(function Turnstile({ onToken, theme = 'dark', style }, ref) {
  const boxRef = useRef(null);
  const widgetId = useRef(null);
  const cbRef = useRef(onToken);
  cbRef.current = onToken;

  const emit = (t) => {
    if (t) {
      const w = waiters.current; waiters.current = [];
      w.forEach((f) => f(t));
    }
    return cbRef.current && cbRef.current(t);
  };

  const waiters = useRef([]);
  const lastToken = useRef(null);
  const errorCount = useRef(0);
  const [failed, setFailed] = useState(false); // script não carregou ou erros repetidos
  const [attempt, setAttempt] = useState(0);   // incrementa para tentar de novo

  useImperativeHandle(ref, () => ({
    // Reseta e aguarda um token novo (tokens são de uso único). Resolve null no timeout.
    getFreshToken(timeoutMs = 15000) {
      return new Promise((resolve) => {
        const t = setTimeout(() => {
          waiters.current = waiters.current.filter((w) => w !== done);
          resolve(null);
        }, timeoutMs);
        const done = (tok) => { clearTimeout(t); resolve(tok); };
        waiters.current.push(done);
        lastToken.current = null;
        emit(null);
        if (window.turnstile && widgetId.current != null) {
          try { window.turnstile.reset(widgetId.current); } catch { /* ignore */ }
        }
      });
    },
    reset() {
      emit(null);
      if (window.turnstile && widgetId.current != null) {
        try { window.turnstile.reset(widgetId.current); } catch { /* ignore */ }
      }
    }
  }));

  useEffect(() => {
    let cancelled = false;
    setFailed(false);
    errorCount.current = 0;
    loadScript()
      .then((ts) => {
        if (cancelled || !boxRef.current || widgetId.current != null) return;
        widgetId.current = ts.render(boxRef.current, {
          sitekey: TURNSTILE_SITE_KEY,
          theme,
          callback: (t) => { errorCount.current = 0; emit(t); },
          'expired-callback': () => {
            emit(null);
            try { ts.reset(widgetId.current); } catch { /* ignore */ }
          },
          'error-callback': () => {
            emit(null);
            errorCount.current += 1;
            if (errorCount.current > MAX_AUTO_RESETS) {
              setFailed(true);
              return;
            }
            try { ts.reset(widgetId.current); } catch { /* ignore */ }
          }
        });
      })
      .catch((e) => {
        console.error(e);
        if (!cancelled) setFailed(true);
      });
    return () => {
      cancelled = true;
      if (window.turnstile && widgetId.current != null) {
        try { window.turnstile.remove(widgetId.current); } catch { /* ignore */ }
      }
      widgetId.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [theme, attempt]);

  const retry = () => {
    // remove script com falha para forçar novo carregamento
    scriptPromise = null;
    document.querySelectorAll(`script[src="${SCRIPT_SRC}"]`).forEach((el) => { if (!window.turnstile) el.remove(); });
    setAttempt((n) => n + 1);
  };

  return (
    <>
      <div ref={boxRef} style={{ margin: '12px 0', minHeight: failed ? 0 : 65, ...style }} />
      {failed && (
        <div role="alert" style={{ color: '#f87171', fontSize: '0.9rem', margin: '8px 0' }}>
          Não foi possível carregar a verificação. Recarregue a página ou desative o bloqueador.
          <button type="button" onClick={retry} style={{ marginLeft: 10, padding: '4px 12px', cursor: 'pointer' }}>
            Tentar de novo
          </button>
        </div>
      )}
    </>
  );
});

export default Turnstile;
