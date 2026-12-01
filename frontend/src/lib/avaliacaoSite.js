/**
 * Utilitário seguro para leitura, preservação e atualização da coluna
 * `orcamentos.avaliacaoSite` (que coexiste entre strings legadas e JSON estruturado).
 */

/**
 * Faz parse seguro de `avaliacaoSite`, sempre retornando um objeto plano.
 * Converte valores primitivos legados (ex: `'5'`, `5`, `null`, arrays, strings inválidas) em `{}`.
 * Preserva progresso legado no formato `'N | Etapa'` como `{ progresso: { passo, ponto } }`.
 */
export function parseAvaliacaoSite(raw) {
  if (!raw) return {};

  if (typeof raw === 'object') {
    return Array.isArray(raw) ? {} : { ...raw };
  }

  if (typeof raw === 'string') {
    const trimmed = raw.trim();
    if (!trimmed) return {};

    if (trimmed.startsWith('{')) {
      try {
        const parsed = JSON.parse(trimmed);
        if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
          return { ...parsed };
        }
      } catch {
        return {};
      }
    }

    // String legada de progresso: "2 | Em Manutenção"
    if (trimmed.includes('|')) {
      const [passoStr, ...rest] = trimmed.split('|');
      const passo = parseInt(passoStr.trim(), 10);
      const ponto = rest.join('|').trim();
      if (!Number.isNaN(passo) || ponto) {
        return {
          progresso: {
            passo: Number.isNaN(passo) ? 0 : passo,
            ponto
          }
        };
      }
    }
  }

  return {};
}

/**
 * Extrai `{ passo, ponto }` do serviço sem exigir sobrescrita de JSON estruturado.
 */
export function parseProgresso(status, avaliacaoSite) {
  if (status === 'Finalizado') {
    return { passo: 4, ponto: 'Serviço Concluído' };
  }

  const obj = parseAvaliacaoSite(avaliacaoSite);
  if (obj.progresso && typeof obj.progresso === 'object') {
    const passo = parseInt(obj.progresso.passo, 10);
    return {
      passo: Number.isNaN(passo) ? 0 : passo,
      ponto: obj.progresso.ponto || ''
    };
  }

  if (status === 'Agendado') {
    return { passo: 0, ponto: 'Agendamento Confirmado' };
  }

  return { passo: 0, ponto: 'Orçamento Recebido' };
}

/**
 * Atualiza `{ passo, ponto }` dentro do JSON de `avaliacaoSite` preservando
 * integralmente `veiculo`, `pecas`, `servicos`, `mecanicos_atribuidos`,
 * `entrada_paga`, `saldo_pendente` e quaisquer outros metadados existentes.
 */
export function mergeProgressoAvaliacaoSite(rawAvaliacaoSite, passo, ponto) {
  const obj = parseAvaliacaoSite(rawAvaliacaoSite);
  const passoNum = parseInt(passo, 10);
  obj.progresso = {
    passo: Number.isNaN(passoNum) ? 0 : passoNum,
    ponto: ponto ?? ''
  };
  return JSON.stringify(obj);
}
