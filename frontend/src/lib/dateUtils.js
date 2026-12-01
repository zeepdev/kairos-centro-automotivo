/**
 * Helpers de data ancorados no fuso horário de Brasília (`America/Sao_Paulo`),
 * evitando desvio de D+1 / D-1 após as 21:00 BRT causado por `toISOString().split('T')[0]`.
 */

const TZ_OFICINA = 'America/Sao_Paulo';

/**
 * Retorna a data local da oficina no formato `YYYY-MM-DD`.
 */
export function hojeLocal(date = new Date()) {
  try {
    const parts = new Intl.DateTimeFormat('en-CA', {
      timeZone: TZ_OFICINA,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit'
    }).formatToParts(date);
    const year = parts.find(p => p.type === 'year')?.value;
    const month = parts.find(p => p.type === 'month')?.value;
    const day = parts.find(p => p.type === 'day')?.value;
    if (year && month && day) return `${year}-${month}-${day}`;
  } catch {
    // Fallback para runtime sem Intl timeZone completo
  }
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

/**
 * Retorna o mês-ano atual da oficina no formato `YYYY-MM`.
 */
export function mesAtualLocal(date = new Date()) {
  return hojeLocal(date).slice(0, 7);
}

/**
 * Extrai `YYYY-MM-DD` de strings DATE ou TIMESTAMPTZ (ex: `'2026-11-30 00:00:00+00'`).
 * Se a string tiver horário não-meia-noite com offset/Z (ex: timestamp real de evento),
 * ainda aceita conversão opcional via `convertTimestamp` para o fuso da oficina.
 */
export function extrairDataYMD(raw, { convertTimestamp = false } = {}) {
  if (!raw) return '';
  if (raw instanceof Date) return hojeLocal(raw);
  const str = String(raw).trim();
  if (!str) return '';

  const hasTimestampWithTz = /^\d{4}-\d{2}-\d{2}[T ]\d{2}:\d{2}(?::\d{2}(?:\.\d+)?)?(?:Z|[+-]\d{2}(?::?\d{2})?)$/i.test(str);
  const isExactMidnightUtc = /^\d{4}-\d{2}-\d{2}[T ]00:00:00(?:\.0+)?(?:Z|[+-]00(?::?00)?)$/i.test(str);

  if (convertTimestamp && hasTimestampWithTz && !isExactMidnightUtc) {
    const normalizedIso = str
      .replace(/^(\d{4}-\d{2}-\d{2})\s+/, '$1T')
      .replace(/([+-]\d{2})(\d{2})?$/, (_, hh, mm) => `${hh}:${mm || '00'}`);
    const dt = new Date(normalizedIso);
    if (!Number.isNaN(dt.getTime())) return hojeLocal(dt);
  }

  const m = str.match(/^(\d{4}-\d{2}-\d{2})/);
  return m ? m[1] : '';
}

/**
 * Soma ou subtrai `deltaDays` a partir de `YYYY-MM-DD` sem sofrer com horário de verão ou UTC.
 */
export function deslocarDiasLocal(ymdStr, deltaDays) {
  const base = extrairDataYMD(ymdStr) || hojeLocal();
  const [y, m, d] = base.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + (Number(deltaDays) || 0)));
  const yy = dt.getUTCFullYear();
  const mm = String(dt.getUTCMonth() + 1).padStart(2, '0');
  const dd = String(dt.getUTCDate()).padStart(2, '0');
  return `${yy}-${mm}-${dd}`;
}

/**
 * Soma ou subtrai `deltaMonths` a partir de `YYYY-MM` ou `YYYY-MM-DD`, retornando `YYYY-MM`.
 */
export function deslocarMesesLocal(ymStr, deltaMonths) {
  const clean = String(ymStr || '').trim();
  const m = clean.match(/^(\d{4})-(\d{2})/);
  const base = m ? [Number(m[1]), Number(m[2])] : mesAtualLocal().split('-').map(Number);
  const dt = new Date(Date.UTC(base[0], base[1] - 1 + (Number(deltaMonths) || 0), 1));
  const yy = dt.getUTCFullYear();
  const mm = String(dt.getUTCMonth() + 1).padStart(2, '0');
  return `${yy}-${mm}`;
}

/**
 * Formata uma data `YYYY-MM-DD` (ou timestamp com offset/Z) para `DD/MM/YYYY` no fuso da oficina.
 */
export function formatDateLocalBR(raw, { convertTimestamp = true } = {}) {
  const ymd = extrairDataYMD(raw, { convertTimestamp });
  if (!ymd) return '-';
  const [y, m, d] = ymd.split('-');
  return `${d}/${m}/${y}`;
}
