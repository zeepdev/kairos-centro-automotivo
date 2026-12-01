/**
 * Helpers puros de sincronização e prevenção de duplicidade/deslocamento no Fluxo de Caixa.
 */

import { extrairDataYMD } from './dateUtils.js';

const isRowEmptyPlaceholder = (row) => !row || (!row.descricao && !row.valor);

export const isEntradaSinalDesc = (desc) => String(desc || '').includes('ENTRADA / SINAL');

/**
 * Anexa `newEntry` ao final da lista de lançamentos preservando os índices já existentes
 * (evita deslocamento de índices `fc_entrada_YYYY-MM-DD_0` / `fc_saida_YYYY-MM-DD_0`).
 */
export function appendLaunchRow(list, newEntry) {
  const safe = Array.isArray(list) ? list : [];
  if (safe.length === 1 && isRowEmptyPlaceholder(safe[0])) {
    return [newEntry];
  }
  return [...safe, newEntry];
}

/**
 * Verifica se um orçamento já foi lançado na lista de entradas do caixa.
 * Usa `orcamento_id` estruturado ou fronteira numérica exata (`#12` não colide com `#120`),
 * diferenciando entrada parcial (`ENTRADA / SINAL`) de pagamento integral/quitação.
 */
export function hasOrcamentoLaunch(list, budgetId, { tipo = 'integral' } = {}) {
  if (!Array.isArray(list) || budgetId === null || budgetId === undefined || budgetId === '') {
    return false;
  }

  const escapedId = String(budgetId).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const orcRegex = new RegExp(`Orçamento #${escapedId}(?:\\D|$)`);

  return list.some(item => {
    if (!item) return false;
    if (item.orcamento_id !== null && item.orcamento_id !== undefined && String(item.orcamento_id) === String(budgetId)) {
      const itemTipo = item.tipo_baixa || (isEntradaSinalDesc(item.descricao) ? 'parcial' : 'integral');
      return tipo === 'parcial' ? itemTipo === 'parcial' : itemTipo !== 'parcial';
    }
    if (!item.descricao || !orcRegex.test(item.descricao)) return false;
    return tipo === 'parcial' ? isEntradaSinalDesc(item.descricao) : !isEntradaSinalDesc(item.descricao);
  });
}

/**
 * Compara um item de saída do caixa com um gasto fixo por `gasto_id` ou descrição exata
 * (evita colisão por substring, ex.: `"Aluguel"` vs `"Aluguel de Betoneira"`).
 */
export function isSameGastoEntry(item, { gastoId = null, descricao = '' } = {}) {
  if (!item) return false;
  if (gastoId !== null && gastoId !== undefined && item.gasto_id !== null && item.gasto_id !== undefined) {
    return String(item.gasto_id) === String(gastoId);
  }
  if (!descricao || !item.descricao) return false;
  if (item.descricao === descricao) return true;
  return item.descricao === `Gasto: ${descricao}` || item.descricao.startsWith(`Gasto: ${descricao} (`);
}

/**
 * Verifica se um gasto fixo já foi lançado na lista de saídas usando `gasto_id` ou descrição exata.
 */
export function hasGastoLaunch(list, criteria = {}) {
  if (!Array.isArray(list)) return false;
  return list.some(item => isSameGastoEntry(item, criteria));
}

/**
 * Verifica se já existe fechamento de caixa salvo para a data informada (`YYYY-MM-DD`).
 */
export function hasFechamentoNaData(list, dataYmd) {
  const alvo = extrairDataYMD(dataYmd);
  if (!alvo || !Array.isArray(list)) return false;
  return list.some(item => item && extrairDataYMD(item.data) === alvo);
}
