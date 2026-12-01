import { supabase } from './supabase';

const LS_CLASSIFICACOES = 'kadosh_dre_classificacoes';
const LS_FECHAMENTOS = 'kadosh_dre_fechamentos';
const LS_AJUSTES = 'kadosh_dre_ajustes';
const LS_METAS = 'kadosh_financeiro_metas';

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function gerarUUID() {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    const v = c === 'x' ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

// Helper de localStorage com try/catch
function getLocalItem(key, defaultValue = []) {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return defaultValue;
    const parsed = JSON.parse(raw);
    if (parsed === null || parsed === undefined) return defaultValue;
    if (Array.isArray(defaultValue) && !Array.isArray(parsed)) return defaultValue;
    if (
      defaultValue &&
      typeof defaultValue === 'object' &&
      !Array.isArray(defaultValue) &&
      (typeof parsed !== 'object' || Array.isArray(parsed))
    ) {
      return defaultValue;
    }
    return parsed;
  } catch (e) {
    console.warn(`Erro ao ler ${key} local:`, e);
    return defaultValue;
  }
}

function setLocalItem(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch (e) {
    console.warn(`Erro ao salvar ${key} local:`, e);
  }
}

// ==========================================
// 1. CLASSIFICAÇÕES CONTÁBEIS DA DRE
// ==========================================

export async function fetchDREClassificacoes(mesCompetencia) {
  try {
    let query = supabase.from('dre_classificacoes').select('*');
    if (mesCompetencia) {
      query = query.eq('mes_competencia', mesCompetencia);
    }
    const { data, error } = await query;
    if (error) throw error;
    if (Array.isArray(data)) {
      // Sincroniza o cache local mesmo quando o período retornar [] (evita cache zumbi)
      if (mesCompetencia) {
        const local = getLocalItem(LS_CLASSIFICACOES, []);
        const outros = local.filter(item => item.mes_competencia !== mesCompetencia);
        setLocalItem(LS_CLASSIFICACOES, [...outros, ...data]);
      } else {
        setLocalItem(LS_CLASSIFICACOES, data);
      }
      return data;
    }
  } catch (err) {
    console.warn('Falha ao buscar dre_classificacoes no Supabase, usando cache local:', err?.message || err);
  }

  const local = getLocalItem(LS_CLASSIFICACOES, []);
  if (mesCompetencia) {
    return local.filter(c => c.mes_competencia === mesCompetencia);
  }
  return local;
}

export async function saveDREClassificacao(classificacao) {
  const item = {
    ...classificacao,
    updated_at: new Date().toISOString()
  };

  const { error } = await supabase.from('dre_classificacoes').upsert([item]);
  if (error) {
    console.error('Erro ao salvar classificação DRE no Supabase:', error);
    throw new Error(error.message || 'Erro ao salvar classificação DRE no banco de dados.');
  }

  // Atualiza cache local somente após persistência confirmada no servidor
  const local = getLocalItem(LS_CLASSIFICACOES, []);
  const index = local.findIndex(c => c.id === item.id);
  if (index >= 0) {
    local[index] = item;
  } else {
    local.push(item);
  }
  setLocalItem(LS_CLASSIFICACOES, local);

  return item;
}

export async function saveDREClassificacoesBatch(list) {
  if (!list || list.length === 0) return [];

  const timestamp = new Date().toISOString();
  const payload = list.map(i => ({ ...i, updated_at: i.updated_at || timestamp }));

  const { error } = await supabase.from('dre_classificacoes').upsert(payload);
  if (error) {
    console.error('Erro ao salvar lote de classificações DRE no Supabase:', error);
    throw new Error(error.message || 'Erro ao salvar lote de classificações DRE no banco de dados.');
  }

  const local = getLocalItem(LS_CLASSIFICACOES, []);
  const map = new Map();
  local.forEach(i => map.set(i.id, i));
  payload.forEach(i => map.set(i.id, i));
  setLocalItem(LS_CLASSIFICACOES, Array.from(map.values()));

  return payload;
}

// ==========================================
// 2. FECHAMENTOS MENSAIS CONGELADOS
// ==========================================

export async function fetchDREFechamento(mesAno) {
  try {
    const { data, error } = await supabase
      .from('dre_fechamentos')
      .select('*')
      .eq('mes_ano', mesAno)
      .maybeSingle();

    if (error) throw error;

    const local = getLocalItem(LS_FECHAMENTOS, {});
    if (data) {
      local[mesAno] = data;
    } else {
      delete local[mesAno];
    }
    setLocalItem(LS_FECHAMENTOS, local);
    return data || null;
  } catch (e) {
    console.warn('Falha ao buscar fechamento DRE no Supabase, usando cache local:', e?.message || e);
  }

  const local = getLocalItem(LS_FECHAMENTOS, {});
  return local[mesAno] || null;
}

export async function saveDREFechamento(mesAno, dadosDre, encerradoPor, observacoes = '') {
  const payload = {
    mes_ano: mesAno,
    status: 'encerrado',
    dados_dre: dadosDre,
    encerrado_por: encerradoPor || 'Administração Kairós',
    data_encerramento: new Date().toISOString(),
    observacoes,
    updated_at: new Date().toISOString()
  };

  const { error } = await supabase.from('dre_fechamentos').upsert([payload]);
  if (error) {
    console.error('Erro ao gravar fechamento DRE no Supabase:', error);
    throw new Error(error.message || 'Erro ao gravar fechamento da DRE no banco de dados.');
  }

  const local = getLocalItem(LS_FECHAMENTOS, {});
  local[mesAno] = payload;
  setLocalItem(LS_FECHAMENTOS, local);

  return payload;
}

export async function reabrirDREFechamento(mesAno) {
  const { error } = await supabase
    .from('dre_fechamentos')
    .update({ status: 'aberto', updated_at: new Date().toISOString() })
    .eq('mes_ano', mesAno);

  if (error) {
    console.error('Erro ao reabrir fechamento DRE no Supabase:', error);
    throw new Error(error.message || 'Erro ao reabrir fechamento da DRE no banco de dados.');
  }

  const local = getLocalItem(LS_FECHAMENTOS, {});
  if (local[mesAno]) {
    local[mesAno].status = 'aberto';
    local[mesAno].reaberto_em = new Date().toISOString();
    setLocalItem(LS_FECHAMENTOS, local);
  }

  return true;
}

// ==========================================
// 3. AJUSTES CONTÁBEIS
// ==========================================

export async function fetchDREAJustes(mesAno) {
  try {
    const { data, error } = await supabase
      .from('dre_ajustes')
      .select('*')
      .eq('mes_ano', mesAno)
      .order('created_at', { ascending: true });

    if (error) throw error;

    if (Array.isArray(data)) {
      const local = getLocalItem(LS_AJUSTES, []);
      const outros = local.filter(a => a.mes_ano !== mesAno);
      setLocalItem(LS_AJUSTES, [...outros, ...data]);
      return data;
    }
  } catch (e) {
    console.warn('Falha ao buscar ajustes DRE no Supabase, usando cache local:', e?.message || e);
  }

  const local = getLocalItem(LS_AJUSTES, []);
  return local.filter(a => a.mes_ano === mesAno);
}

export async function saveDREAJuste(ajuste) {
  const idValido = UUID_RE.test(String(ajuste?.id || '')) ? ajuste.id : gerarUUID();
  const item = {
    ...ajuste,
    id: idValido,
    created_at: ajuste?.created_at || new Date().toISOString()
  };

  const { error } = await supabase.from('dre_ajustes').insert([item]);
  if (error) {
    console.error('Erro ao salvar ajuste contábil DRE no Supabase:', error);
    throw new Error(error.message || 'Erro ao gravar ajuste contábil no banco de dados.');
  }

  const local = getLocalItem(LS_AJUSTES, []);
  local.push(item);
  setLocalItem(LS_AJUSTES, local);

  return item;
}

export async function deleteDREAJuste(id) {
  if (UUID_RE.test(String(id || ''))) {
    const { error } = await supabase.from('dre_ajustes').delete().eq('id', id);
    if (error) {
      console.error('Erro ao excluir ajuste contábil DRE no Supabase:', error);
      throw new Error(error.message || 'Erro ao excluir ajuste contábil no banco de dados.');
    }
  }

  const local = getLocalItem(LS_AJUSTES, []);
  setLocalItem(LS_AJUSTES, local.filter(a => a.id !== id));

  return true;
}

// ==========================================
// 4. METAS E ORÇAMENTO EMPRESARIAL
// ==========================================

export async function fetchFinanceiroMetas(mesAno) {
  try {
    const { data, error } = await supabase
      .from('financeiro_metas')
      .select('*')
      .eq('mes_ano', mesAno)
      .maybeSingle();

    if (error) throw error;

    const local = getLocalItem(LS_METAS, {});
    if (data) {
      local[mesAno] = data;
    } else {
      delete local[mesAno];
    }
    setLocalItem(LS_METAS, local);
    return data || null;
  } catch (e) {
    console.warn('Falha ao buscar financeiro_metas no Supabase, usando cache local:', e?.message || e);
  }

  const local = getLocalItem(LS_METAS, {});
  return local[mesAno] || null;
}

export async function saveFinanceiroMetas(mesAno, dadosMetas) {
  const payload = {
    mes_ano: mesAno,
    ...dadosMetas,
    updated_at: new Date().toISOString()
  };

  const { error } = await supabase.from('financeiro_metas').upsert([payload]);
  if (error) {
    console.error('Erro ao salvar metas financeiras no Supabase:', error);
    throw new Error(error.message || 'Erro ao salvar metas financeiras no banco de dados.');
  }

  const local = getLocalItem(LS_METAS, {});
  local[mesAno] = payload;
  setLocalItem(LS_METAS, local);

  return payload;
}
