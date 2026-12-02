import { apiFetch } from '../../lib/apiFetch';
import React, { useState, useEffect, useMemo } from 'react';
import { createPortal } from 'react-dom';
import { supabase } from '../../lib/supabase';
import { hojeLocal, extrairDataYMD, formatDateLocalBR } from '../../lib/dateUtils';
import { appendLaunchRow, hasGastoLaunch, isSameGastoEntry } from '../../lib/fluxoSync';
import { registrarLog } from '../../services/logService';
import './gastos.css';

const STORAGE_KEY = 'kadosh_gastos_fixos';
const ALERT_STORAGE_KEY = 'kadosh_gastos_alert_sent_date';

const CATEGORIAS = [
  'Instalações & Aluguel',
  'Energia, Água & Telefonia',
  'Salários & Pró-Labore',
  'Softwares, Sistemas & IT',
  'Impostos, Taxas & Licenças',
  'Manutenção & Equipamentos',
  'Fornecedores & Insumos',
  'Seguros & Segurança',
  'Outros Gastos Fixos'
];

const RECORRENCIAS = [
  { id: 'mensal', label: 'Mensal (Todo mês)' },
  { id: 'semanal', label: 'Semanal (Toda semana)' },
  { id: 'quinzenal', label: 'Quinzenal (A cada 15 dias)' },
  { id: 'trimestral', label: 'Trimestral (A cada 3 meses)' },
  { id: 'semestral', label: 'Semestral (A cada 6 meses)' },
  { id: 'anual', label: 'Anual (1 vez por ano)' }
];

// Funções de Cálculo de Datas e Parcelamento
function addIntervalToDate(dateStr, recorrencia, step) {
  const ymd = extrairDataYMD(dateStr);
  if (!ymd) return '';
  const [ano, mes, dia] = ymd.split('-').map(Number);
  const dt = new Date(Date.UTC(ano, mes - 1, dia));

  if (recorrencia === 'semanal') {
    dt.setUTCDate(dt.getUTCDate() + 7 * step);
  } else if (recorrencia === 'quinzenal') {
    dt.setUTCDate(dt.getUTCDate() + 15 * step);
  } else {
    const monthsDelta =
      recorrencia === 'mensal' ? step :
      recorrencia === 'trimestral' ? 3 * step :
      recorrencia === 'semestral' ? 6 * step :
      recorrencia === 'anual' ? 12 * step : 0;

    if (monthsDelta !== 0) {
      dt.setUTCMonth(dt.getUTCMonth() + monthsDelta);
      if (dt.getUTCDate() !== dia) {
        dt.setUTCDate(0); // Último dia do mês alvo caso tenha menos dias (ex: 31 -> 28/29/30)
      }
    }
  }

  const y = dt.getUTCFullYear();
  const m = String(dt.getUTCMonth() + 1).padStart(2, '0');
  const d = String(dt.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function gerarListaDatasParcelas(dataInicio, modo, dataFinal, qtdParcelas, recorrencia) {
  if (!dataInicio) return [];
  const datas = [];

  if (modo === 'qtd_parcelas') {
    const total = Math.max(1, Math.min(120, parseInt(qtdParcelas, 10) || 1));
    for (let i = 0; i < total; i++) {
      datas.push(addIntervalToDate(dataInicio, recorrencia, i));
    }
  } else {
    // modo data_final
    if (!dataFinal) {
      datas.push(dataInicio);
      return datas;
    }
    let step = 0;
    while (step < 120) {
      const dt = addIntervalToDate(dataInicio, recorrencia, step);
      if (dt > dataFinal) break;
      datas.push(dt);
      step++;
    }
  }
  return datas;
}

export default function GastosFixos() {
  const [gastos, setGastos] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('todos'); // 'todos', 'em_aberto', 'vencido', 'pago', 'alerta7dias'
  const [categoriaFilter, setCategoriaFilter] = useState('todas');
  
  // Controle de sanfonas (accordions) abertas
  const [expandedParents, setExpandedParents] = useState(new Set());

  // Modal Principal de Cadastro / Edição
  const [showModal, setShowModal] = useState(false);
  const [editingGasto, setEditingGasto] = useState(null);

  // Form State
  const [descricao, setDescricao] = useState('');
  const [categoria, setCategoria] = useState(CATEGORIAS[0]);
  const [valor, setValor] = useState('');
  const [tipoCadastro, setTipoCadastro] = useState('simples'); // 'simples' (mensal contínuo) ou 'parcelado' (agrupado em parcelas)
  const [modoParcelas, setModoParcelas] = useState('data_final'); // 'data_final' ou 'qtd_parcelas'
  const [dataVencimento, setDataVencimento] = useState(() => hojeLocal());
  const [dataFinal, setDataFinal] = useState('');
  const [qtdParcelas, setQtdParcelas] = useState('3');
  const [recorrencia, setRecorrencia] = useState('mensal');
  const [status, setStatus] = useState('em_aberto'); // 'pago' ou 'em_aberto'
  const [observacoes, setObservacoes] = useState('');

  // Modal de Baixa de Pagamento com Valor Editável
  const [payingGasto, setPayingGasto] = useState(null);
  const [payingValorReal, setPayingValorReal] = useState('');
  const [updateDefaultEstimate, setUpdateDefaultEstimate] = useState(false);
  const [metodoPagamento, setMetodoPagamento] = useState('PIX');
  const [contaDestino, setContaDestino] = useState('Mercado Pago KAIRÓS');

  // Estado de envio de alerta de e-mail
  const [sendingAlert, setSendingAlert] = useState(false);
  const [alertStatusMessage, setAlertStatusMessage] = useState(null);

  // Auxiliares de Datas
  const hojeStr = hojeLocal();

  const getDaysDiff = (dateStr) => {
    const ymd = extrairDataYMD(dateStr);
    if (!ymd) return null;
    const [ano, mes, dia] = ymd.split('-').map(Number);
    const [hy, hm, hd] = hojeStr.split('-').map(Number);
    const diffMs = Date.UTC(ano, mes - 1, dia) - Date.UTC(hy, hm - 1, hd);
    return Math.round(diffMs / 86400000);
  };

  const formatCurrency = (val) => {
    return new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(val || 0);
  };

  const formatDate = (dateStr) => {
    const formatted = formatDateLocalBR(dateStr);
    return formatted === '-' ? '—' : formatted;
  };

  // Carregar Gastos Fixos (Supabase + localStorage fallback)
  // Carregar Gastos Fixos (Supabase + localStorage fallback transparente)
  const fetchGastos = async () => {
    setLoading(true);
    try {
      const { data, error } = await supabase
        .from('gastos_fixos')
        .select('*')
        .order('data_vencimento', { ascending: true });

      if (error) {
        console.warn('Fallback local para gastos fixos:', error.message);
        const local = localStorage.getItem(STORAGE_KEY);
        if (local) {
          const parsed = JSON.parse(local);
          setGastos(parsed);
          checkAndSendDailyAlert(parsed);
        } else {
          setGastos([]);
        }
      } else {
        let list = Array.isArray(data) ? [...data] : [];
        // Se houver dados locais naquele computador, preserva e sincroniza silenciosamente para o Supabase
        try {
          const localStr = localStorage.getItem(STORAGE_KEY);
          if (localStr) {
            const localList = JSON.parse(localStr);
            if (Array.isArray(localList) && localList.length > 0) {
              const pendentes = localList.filter(l => !list.some(d => d.id === l.id));
              if (pendentes.length > 0) {
                try {
                  await supabase.from('gastos_fixos').upsert(pendentes, { onConflict: 'id' });
                } catch (errUp) {
                  console.warn('Tentativa de sincronização com Supabase pendente:', errUp);
                }
                // Mescla os pendentes para que NADA seja perdido na visualização ou no cache local
                list = [...list, ...pendentes];
              }
            }
          }
        } catch (eSync) {
          console.warn('Erro ao mesclar dados locais:', eSync);
        }

        setGastos(list);
        localStorage.setItem(STORAGE_KEY, JSON.stringify(list));
        checkAndSendDailyAlert(list);
      }
    } catch (err) {
      console.warn('Usando armazenamento local para Gastos Fixos:', err);
      const local = localStorage.getItem(STORAGE_KEY);
      if (local) {
        const parsed = JSON.parse(local);
        setGastos(parsed);
        checkAndSendDailyAlert(parsed);
      }
    } finally {
      setLoading(false);
    }
  };

  // Checagem automática 1x por dia ao abrir
  const checkAndSendDailyAlert = async (lista) => {
    const lastSent = localStorage.getItem(ALERT_STORAGE_KEY);
    if (lastSent === hojeStr) return;

    const hasAlerts = lista.some(g => {
      const dv = getDaysDiff(g.data_vencimento);
      const df = g.data_final ? getDaysDiff(g.data_final) : null;
      const vencAlerta = g.status !== 'pago' && dv !== null && dv >= 0 && dv <= 7;
      const finalAlerta = df !== null && df >= 0 && df <= 7;
      return vencAlerta || finalAlerta;
    });

    if (hasAlerts) {
      try {
        await apiFetch('/api/send-gastos-fixos-alert', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ gastosList: lista })
        });
        localStorage.setItem(ALERT_STORAGE_KEY, hojeStr);
      } catch (e) {
        console.warn('Alerta diário por e-mail falhou:', e.message);
      }
    }
  };

  // Disparo manual do alerta por e-mail
  const handleTriggerEmailAlertsManual = async () => {
    setSendingAlert(true);
    setAlertStatusMessage(null);

    try {
      const res = await apiFetch('/api/send-gastos-fixos-alert', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ gastosList: gastos })
      });
      const json = await res.json();

      if (json.success) {
        if (json.count > 0) {
          const msg = `📧 E-mail de alerta enviado com sucesso para ${json.recipients?.join(', ') || 'os administradores'} contendo ${json.count} conta(s)/contrato(s) a vencer em até 7 dias!`;
          setAlertStatusMessage({ type: 'success', text: msg });
          alert(msg);
        } else {
          const msg = `✅ Nenhuma conta ou contrato a vencer nos próximos 7 dias! Tudo em dia.`;
          setAlertStatusMessage({ type: 'info', text: msg });
          alert(msg);
        }
        localStorage.setItem(ALERT_STORAGE_KEY, hojeStr);
      } else {
        throw new Error(json.error || 'Erro ao disparar alertas.');
      }
    } catch (err) {
      console.error('Erro ao enviar alertas:', err);
      alert('Erro ao enviar e-mail de alerta: ' + err.message);
      setAlertStatusMessage({ type: 'error', text: 'Falha ao enviar e-mail: ' + err.message });
    } finally {
      setSendingAlert(false);
    }
  };

  // Inscrição Realtime no Supabase
  useEffect(() => {
    fetchGastos();

    const channel = supabase
      .channel('gastos_fixos_realtime')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'gastos_fixos' }, () => {
        fetchGastos();
      })
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, []);

  const saveLocalGastos = (newList) => {
    setGastos(newList);
    localStorage.setItem(STORAGE_KEY, JSON.stringify(newList));
  };

  // Alternar visualização da sanfona (accordion)
  const toggleAccordion = (parentId) => {
    setExpandedParents(prev => {
      const next = new Set(prev);
      if (next.has(parentId)) {
        next.delete(parentId);
      } else {
        next.add(parentId);
      }
      return next;
    });
  };

  const expandAllGroups = (allParentIds) => {
    setExpandedParents(new Set(allParentIds));
  };

  const collapseAllGroups = () => {
    setExpandedParents(new Set());
  };

  // Abrir Modal para Criar ou Editar
  const handleOpenModal = (item = null, parentContext = null) => {
    if (item) {
      setEditingGasto(item);
      setDescricao(item.descricao ? item.descricao.replace(/\s*\(Parcela \d+\/\d+\)/, '') : '');
      setCategoria(item.categoria || CATEGORIAS[0]);
      setValor(item.valor !== undefined ? item.valor.toString() : '');
      setDataVencimento(item.data_vencimento || hojeStr);
      setDataFinal(item.data_final || '');
      setRecorrencia(item.recorrencia || 'mensal');
      setStatus(item.status === 'pago' ? 'pago' : 'em_aberto');
      setObservacoes(item.observacoes || '');
      setTipoCadastro(item.is_parent || item.parent_id ? 'parcelado' : 'simples');
      setModoParcelas(item.data_final ? 'data_final' : 'qtd_parcelas');
      setQtdParcelas(item.total_parcelas ? item.total_parcelas.toString() : '3');
    } else {
      setEditingGasto(null);
      setDescricao('');
      setCategoria(CATEGORIAS[0]);
      setValor('');
      setDataVencimento(hojeStr);
      setDataFinal('');
      setQtdParcelas('3');
      setModoParcelas('data_final');
      setRecorrencia('mensal');
      setTipoCadastro('simples');
      setStatus('em_aberto');
      setObservacoes('');
    }
    setShowModal(true);
  };

  // Prévia das parcelas no modal
  const datasPrevia = useMemo(() => {
    if (tipoCadastro !== 'parcelado') return [];
    return gerarListaDatasParcelas(dataVencimento, modoParcelas, dataFinal, qtdParcelas, recorrencia);
  }, [tipoCadastro, dataVencimento, modoParcelas, dataFinal, qtdParcelas, recorrencia]);

  // Salvar Novo Gasto ou Alteração (Com geração automática de parcelas e agrupamento na Parcela Mãe)
  const handleSaveGasto = async (e) => {
    e.preventDefault();
    if (!descricao.trim() || !dataVencimento) {
      alert('Por favor, preencha a descrição e a data de vencimento.');
      return;
    }

    const valNum = parseFloat(valor) || 0;

    // CASO 1: Edição de um item existente (único ou parcela específica)
    if (editingGasto) {
      const payload = {
        ...editingGasto,
        descricao: descricao.trim(),
        categoria,
        valor: valNum,
        data_vencimento: dataVencimento,
        data_final: dataFinal || null,
        recorrencia,
        status: status === 'pago' ? 'pago' : 'em_aberto',
        data_pagamento: status === 'pago' ? (editingGasto?.data_pagamento || hojeStr) : null,
        observacoes: observacoes.trim(),
        updated_at: new Date().toISOString()
      };

      try {
        const { error } = await supabase.from('gastos_fixos').update(payload).eq('id', editingGasto.id);
        if (error) console.warn('Supabase update fallback:', error.message);
      } catch (err) {}

      const updatedList = gastos.map(g => g.id === editingGasto.id ? payload : g);
      saveLocalGastos(updatedList);

      registrarLog({
        acao: 'EDICAO_GASTO_FIXO',
        modulo: 'Gastos Fixos',
        detalhes: `Gasto Fixo "${payload.descricao}" atualizado.`,
        metadata: payload
      });

      setShowModal(false);
      return;
    }

    // CASO 2: Criação de Gasto Parcelado com Parcela Mãe + Parcelas Filhas
    if (tipoCadastro === 'parcelado' && datasPrevia.length > 1) {
      const parentId = 'mae_' + Date.now();
      const totalP = datasPrevia.length;
      const dataFimCalculada = datasPrevia[datasPrevia.length - 1];

      // Registro da Parcela Mãe (Registro Mestre)
      const parentRecord = {
        id: parentId,
        parent_id: null,
        is_parent: true,
        parcela_numero: null,
        total_parcelas: totalP,
        descricao: descricao.trim(),
        categoria,
        valor: valNum,
        valor_pago_real: null,
        data_vencimento: datasPrevia[0],
        data_final: dataFimCalculada,
        recorrencia,
        status: 'em_aberto',
        data_pagamento: null,
        metodo_pagamento: null,
        conta_destino: null,
        observacoes: observacoes.trim(),
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString()
      };

      // Registros das Parcelas Filhas
      const childrenRecords = datasPrevia.map((dt, idx) => ({
        id: `${parentId}_p${idx + 1}`,
        parent_id: parentId,
        is_parent: false,
        parcela_numero: idx + 1,
        total_parcelas: totalP,
        descricao: `${descricao.trim()} (Parcela ${idx + 1}/${totalP})`,
        categoria,
        valor: valNum,
        valor_pago_real: null,
        data_vencimento: dt,
        data_final: null,
        recorrencia,
        status: 'em_aberto',
        data_pagamento: null,
        metodo_pagamento: null,
        conta_destino: null,
        observacoes: observacoes.trim(),
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString()
      }));

      const novosRegistros = [parentRecord, ...childrenRecords];

      try {
        const { error } = await supabase.from('gastos_fixos').insert(novosRegistros);
        if (error) console.warn('Supabase insert parcelas fallback:', error.message);
      } catch (err) {}

      const updatedList = [...novosRegistros, ...gastos];
      saveLocalGastos(updatedList);

      // Expandir automaticamente a nova parcela mãe para o usuário visualizar
      setExpandedParents(prev => new Set([...prev, parentId]));

      registrarLog({
        acao: 'CRIACAO_GASTO_PARCELADO',
        modulo: 'Gastos Fixos',
        detalhes: `Parcelamento "${descricao.trim()}": ${totalP} parcelas de R$ ${valNum.toFixed(2)} geradas até ${dataFimCalculada}.`,
        metadata: { parentId, totalParcelas: totalP }
      });

      alert(`✅ Parcelamento "${descricao.trim()}" criado com sucesso!\n📁 Foram geradas ${totalP} parcelas agrupadas dentro da Parcela Mãe.`);
      setShowModal(false);
      return;
    }

    // CASO 3: Gasto Fixo Simples / Mensal sem parcelas
    const simpleId = 'gasto_' + Date.now();
    const simpleRecord = {
      id: simpleId,
      parent_id: null,
      is_parent: false,
      parcela_numero: null,
      total_parcelas: null,
      descricao: descricao.trim(),
      categoria,
      valor: valNum,
      valor_pago_real: null,
      data_vencimento: dataVencimento,
      data_final: dataFinal || null,
      recorrencia,
      status: status === 'pago' ? 'pago' : 'em_aberto',
      data_pagamento: status === 'pago' ? hojeStr : null,
      metodo_pagamento: null,
      conta_destino: null,
      observacoes: observacoes.trim(),
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString()
    };

    try {
      const { error } = await supabase.from('gastos_fixos').insert([simpleRecord]);
      if (error) console.warn('Supabase insert simple fallback:', error.message);
    } catch (err) {}

    const updatedList = [simpleRecord, ...gastos];
    saveLocalGastos(updatedList);

    registrarLog({
      acao: 'CRIACAO_GASTO_FIXO',
      modulo: 'Gastos Fixos',
      detalhes: `Gasto Fixo "${simpleRecord.descricao}" (${simpleRecord.categoria}): R$ ${simpleRecord.valor.toFixed(2)} - Vencimento: ${simpleRecord.data_vencimento}.`,
      metadata: simpleRecord
    });

    setShowModal(false);
  };

  // Deletar Gasto Fixo ou Agrupamento Completo
  const handleDeleteGasto = async (item) => {
    if (item.is_parent) {
      if (!window.confirm(`⚠️ Atenção: Deseja excluir a Parcela Mãe "${item.descricao}" e TODAS as suas parcelas vinculadas?`)) {
        return;
      }
      try {
        await supabase.from('gastos_fixos').delete().eq('parent_id', item.id);
        await supabase.from('gastos_fixos').delete().eq('id', item.id);
      } catch (e) {}

      const newList = gastos.filter(g => g.id !== item.id && g.parent_id !== item.id);
      saveLocalGastos(newList);

      registrarLog({
        acao: 'EXCLUSAO_GRUPO_GASTO_FIXO',
        modulo: 'Gastos Fixos',
        detalhes: `Grupo de parcelas "${item.descricao}" e todas as suas parcelas foram excluídos.`,
        metadata: { id: item.id }
      });
      return;
    }

    if (!window.confirm(`Tem certeza que deseja excluir "${item.descricao}"?`)) return;

    try {
      await supabase.from('gastos_fixos').delete().eq('id', item.id);
    } catch (e) {}

    const newList = gastos.filter(g => g.id !== item.id);
    saveLocalGastos(newList);

    registrarLog({
      acao: 'EXCLUSAO_GASTO_FIXO',
      modulo: 'Gastos Fixos',
      detalhes: `Gasto Fixo "${item.descricao}" removido.`,
      metadata: { id: item.id }
    });
  };

  // Marcar como Pago e Lançar Saída Automática no Fluxo de Caixa (Permitindo alterar o valor final pago)
  const handleConfirmPayGasto = async (e) => {
    e.preventDefault();
    if (!payingGasto) return;

    const valPagoNum = parseFloat(payingValorReal) || parseFloat(payingGasto.valor) || 0;

    const updatedPayload = {
      ...payingGasto,
      valor: updateDefaultEstimate ? valPagoNum : (payingGasto.valor || valPagoNum),
      valor_pago_real: valPagoNum,
      status: 'pago',
      data_pagamento: hojeStr,
      metodo_pagamento: metodoPagamento,
      conta_destino: contaDestino
    };

    try {
      // 1. Atualizar Gasto Fixo no Supabase / Local
      try {
        await supabase.from('gastos_fixos').update(updatedPayload).eq('id', payingGasto.id);
      } catch (e) {}

      const newList = gastos.map(g => g.id === payingGasto.id ? updatedPayload : g);
      saveLocalGastos(newList);

      // 2. Lançar Saída Automática no Fluxo de Caixa de Hoje com o Valor REAL Confirmado
      const novaSaida = {
        descricao: `Gasto: ${payingGasto.descricao}${payingGasto.categoria ? ` (${payingGasto.categoria})` : ''}`,
        valor: valPagoNum.toString(),
        metodo: metodoPagamento,
        conta: contaDestino,
        gasto_id: payingGasto.id,
        data_pagamento: hojeStr
      };

      try {
        const draftStr = localStorage.getItem('kadosh_fluxo_caixa_draft');
        const parsedDraft = draftStr ? JSON.parse(draftStr) : {};
        const draft = parsedDraft && typeof parsedDraft === 'object' && !Array.isArray(parsedDraft) ? parsedDraft : {};
        const saidasAtuais = Array.isArray(draft.saidas)
          ? draft.saidas
          : [{ descricao: '', valor: '', metodo: 'PIX', conta: 'Mercado Pago KAIRÓS' }];

        // Evita duplicar e preserva índices existentes sem deslocamento
        if (!hasGastoLaunch(saidasAtuais, { gastoId: payingGasto.id, descricao: novaSaida.descricao })) {
          draft.saidas = appendLaunchRow(saidasAtuais, novaSaida);

          localStorage.setItem('kadosh_fluxo_caixa_draft', JSON.stringify(draft));

          try {
            const { error: draftErr } = await supabase.from('fluxo_caixa_draft').upsert([{
              id: 'current_draft',
              data_caixa: hojeStr,
              saidas: draft.saidas,
              updated_at: new Date().toISOString()
            }]);
            if (draftErr) console.warn('Draft online de saídas retornou erro:', draftErr.message || draftErr);
          } catch (eOnline) {
            console.warn('Draft online de saídas não salvo:', eOnline);
          }
        }

        window.dispatchEvent(new CustomEvent('kadosh_gasto_fixo_paid', { detail: novaSaida }));
      } catch (errDraft) {
        console.warn('Erro ao atualizar rascunho de saídas:', errDraft);
      }

      registrarLog({
        acao: 'PAGAMENTO_GASTO_FIXO',
        modulo: 'Gastos Fixos',
        detalhes: `Baixa no Gasto "${payingGasto.descricao}": R$ ${valPagoNum.toFixed(2)} lançado como Saída no Fluxo de Caixa.`,
        metadata: updatedPayload
      });

      alert(`✅ Gasto "${payingGasto.descricao}" baixado como PAGO!\n💵 Saída de R$ ${valPagoNum.toFixed(2)} lançada no Fluxo de Caixa.`);
      setPayingGasto(null);

    } catch (err) {
      console.error('Erro ao pagar gasto fixo:', err);
      alert('Erro ao dar baixa: ' + err.message);
    }
  };

  // Alternar Status Direto (Abrir modal de baixa com valor editável ou reabrir)
  const handleToggleStatusQuick = async (gasto) => {
    if (gasto.status !== 'pago') {
      setPayingGasto(gasto);
      setPayingValorReal(gasto.valor ? gasto.valor.toString() : '0');
      setUpdateDefaultEstimate(false);
    } else {
      if (!window.confirm(`Deseja reabrir a pendência do gasto "${gasto.descricao}"?`)) return;

      const updated = { ...gasto, status: 'em_aberto', data_pagamento: null, valor_pago_real: null };
      try {
        await supabase.from('gastos_fixos').update(updated).eq('id', gasto.id);
      } catch (e) {}

      const newList = gastos.map(g => g.id === gasto.id ? updated : g);
      saveLocalGastos(newList);

      // Remover do rascunho de saídas se presente
      try {
        const draftStr = localStorage.getItem('kadosh_fluxo_caixa_draft');
        if (draftStr) {
          let draft = JSON.parse(draftStr);
          if (Array.isArray(draft.saidas)) {
            draft.saidas = draft.saidas.filter(s => s && !isSameGastoEntry(s, { gastoId: gasto.id, descricao: gasto.descricao }));
            if (draft.saidas.length === 0) {
              draft.saidas = [{ descricao: '', valor: '', conta: 'Caixa da Empresa' }];
            }
            localStorage.setItem('kadosh_fluxo_caixa_draft', JSON.stringify(draft));
            try {
              const { error: draftErr } = await supabase.from('fluxo_caixa_draft').upsert([{
                id: 'current_draft',
                saidas: draft.saidas,
                updated_at: new Date().toISOString()
              }]);
              if (draftErr) console.warn('Draft online de saídas retornou erro:', draftErr.message || draftErr);
            } catch (eOnline) {
              console.warn('Draft online de saídas não atualizado:', eOnline);
            }
          }
        }
      } catch (e) {}

      window.dispatchEvent(new CustomEvent('kadosh_gasto_fixo_reopened', { detail: { id: gasto.id, descricao: gasto.descricao } }));
    }
  };

  // CÁLCULO DE STATUS INDIVIDUAL DE UM ITEM
  const getComputedStatus = (item) => {
    if (item.status === 'pago') {
      return { 
        label: '🟢 Pago', 
        code: 'pago', 
        color: '#10b981', 
        bg: '#10b98115', 
        border: '#10b981',
        title: 'Conta quitada' 
      };
    }

    if (item.data_vencimento && item.data_vencimento < hojeStr) {
      return { 
        label: '🔴 Vencido', 
        code: 'vencido', 
        color: '#ef4444', 
        bg: '#ef444415', 
        border: '#ef4444',
        title: 'Data limite de vencimento ultrapassada!' 
      };
    }

    const diffVenc = getDaysDiff(item.data_vencimento);
    if (diffVenc !== null && diffVenc >= 0 && diffVenc <= 7) {
      return { 
        label: diffVenc === 0 ? '🔔 Vence HOJE' : `🔔 Vence em ${diffVenc}d`, 
        code: 'alerta7dias', 
        color: '#f59e0b', 
        bg: '#f59e0b20', 
        border: '#f59e0b',
        title: 'Em aberto (Vence nos próximos 7 dias)'
      };
    }

    return { 
      label: '⏳ Em Aberto', 
      code: 'em_aberto', 
      color: '#3b82f6', 
      bg: '#3b82f615', 
      border: '#3b82f6',
      title: 'Em aberto a vencer no prazo' 
    };
  };

  // ESTRUTURAÇÃO DO AGRUPAMENTO: PARCELA MÃE + PARCELAS FILHAS
  const { groupedList, allParentIds } = useMemo(() => {
    const parentMap = new Map();
    const standalone = [];
    const parentsFound = [];

    // 1º Passo: Identificar e registrar todos os pais explícitos
    gastos.forEach(item => {
      if (item.is_parent) {
        parentMap.set(item.id, {
          parent: item,
          children: []
        });
        parentsFound.push(item.id);
      }
    });

    // 2º Passo: Vincular os filhos ao pai ou criar pai virtual se necessário
    gastos.forEach(item => {
      if (item.parent_id) {
        if (!parentMap.has(item.parent_id)) {
          const baseName = item.descricao ? item.descricao.replace(/\s*\(Parcela \d+\/\d+\)/, '') : 'Gasto Parcelado';
          const virtualParent = {
            id: item.parent_id,
            parent_id: null,
            is_parent: true,
            is_virtual: true,
            descricao: baseName,
            categoria: item.categoria || CATEGORIAS[0],
            valor: item.valor || 0,
            recorrencia: item.recorrencia || 'mensal',
            status: 'em_aberto',
            total_parcelas: item.total_parcelas || 1
          };
          parentMap.set(item.parent_id, {
            parent: virtualParent,
            children: []
          });
          parentsFound.push(item.parent_id);
        }
        parentMap.get(item.parent_id).children.push(item);
      } else if (!item.is_parent) {
        standalone.push({
          isGroup: false,
          item
        });
      }
    });

    // 3º Passo: Montar lista agrupada com métricas consolidadas de cada grupo
    const groups = [];
    parentMap.forEach(({ parent, children }) => {
      // Ordenar parcelas por data de vencimento
      children.sort((a, b) => (a.data_vencimento || '').localeCompare(b.data_vencimento || ''));

      const totalParcelas = children.length || parent.total_parcelas || 1;
      const pagas = children.filter(c => c.status === 'pago');
      const vencidas = children.filter(c => getComputedStatus(c).code === 'vencido');
      const emAberto = children.filter(c => c.status !== 'pago' && getComputedStatus(c).code !== 'vencido');
      const alertas7d = children.filter(c => getComputedStatus(c).code === 'alerta7dias');

      const valorTotal = children.reduce((acc, c) => acc + (parseFloat(c.valor) || 0), 0) || (parseFloat(parent.valor) * totalParcelas) || 0;
      const valorPagoTotal = pagas.reduce((acc, c) => acc + (parseFloat(c.valor_pago_real !== undefined && c.valor_pago_real !== null ? c.valor_pago_real : c.valor) || 0), 0);
      const valorRestante = children.filter(c => c.status !== 'pago').reduce((acc, c) => acc + (parseFloat(c.valor) || 0), 0);

      // Próxima parcela a vencer
      const proximaPendente = children.find(c => c.status !== 'pago');

      // Status geral do grupo
      let statusGeral = {
        label: `⏳ Em Aberto (0/${totalParcelas})`,
        code: 'em_aberto',
        color: '#3b82f6',
        bg: '#3b82f615',
        border: '#3b82f6'
      };

      if (vencidas.length > 0) {
        statusGeral = {
          label: `🔴 ${vencidas.length} Vencida(s)`,
          code: 'vencido',
          color: '#ef4444',
          bg: '#ef444415',
          border: '#ef4444'
        };
      } else if (pagas.length === totalParcelas && totalParcelas > 0) {
        statusGeral = {
          label: `🟢 100% Quitado (${pagas.length}/${totalParcelas})`,
          code: 'pago',
          color: '#10b981',
          bg: '#10b98115',
          border: '#10b981'
        };
      } else if (pagas.length > 0) {
        statusGeral = {
          label: `⏳ Em Andamento (${pagas.length}/${totalParcelas} pagas)`,
          code: 'em_aberto',
          color: '#f59e0b',
          bg: '#f59e0b15',
          border: '#f59e0b'
        };
      }

      groups.push({
        isGroup: true,
        parent,
        children,
        totalParcelas,
        pagasCount: pagas.length,
        vencidasCount: vencidas.length,
        alertasCount: alertas7d.length,
        emAbertoCount: emAberto.length,
        valorTotal,
        valorPagoTotal,
        valorRestante,
        proximaPendente,
        statusGeral
      });
    });

    // Combinar e ordenar a lista pela data mais próxima
    const combined = [...groups, ...standalone].sort((a, b) => {
      const dateA = a.isGroup ? (a.proximaPendente?.data_vencimento || a.parent.data_vencimento || '') : (a.item.data_vencimento || '');
      const dateB = b.isGroup ? (b.proximaPendente?.data_vencimento || b.parent.data_vencimento || '') : (b.item.data_vencimento || '');
      return dateA.localeCompare(dateB);
    });

    return {
      groupedList: combined,
      allParentIds: parentsFound
    };
  }, [gastos, hojeStr]);

  // Filtragem da Lista Agrupada
  const filteredData = useMemo(() => {
    return groupedList.filter(entry => {
      if (entry.isGroup) {
        const { parent, children, statusGeral, vencidasCount, alertasCount, pagasCount, totalParcelas } = entry;

        // Filtro por Status
        if (statusFilter === 'vencido' && vencidasCount === 0) return false;
        if (statusFilter === 'alerta7dias' && alertasCount === 0) return false;
        // "Pagos": grupo entra se tiver ao menos 1 parcela paga (antes exigia todas pagas e a lista vinha vazia)
        if (statusFilter === 'pago' && pagasCount === 0) return false;
        if (statusFilter === 'em_aberto' && (pagasCount === totalParcelas || (vencidasCount > 0 && pagasCount === 0))) return false;

        // Filtro por Categoria
        if (categoriaFilter !== 'todas' && parent.categoria !== categoriaFilter) return false;

        // Filtro por Busca
        if (search.trim()) {
          const q = search.toLowerCase();
          const matchParent = parent.descricao?.toLowerCase().includes(q) || parent.categoria?.toLowerCase().includes(q) || parent.observacoes?.toLowerCase().includes(q);
          const matchChildren = children.some(c => c.descricao?.toLowerCase().includes(q) || c.observacoes?.toLowerCase().includes(q));
          if (!matchParent && !matchChildren) return false;
        }

        return true;
      } else {
        const item = entry.item;
        const comp = getComputedStatus(item);

        if (statusFilter === 'alerta7dias') {
          const dv = getDaysDiff(item.data_vencimento);
          const df = item.data_final ? getDaysDiff(item.data_final) : null;
          const isVenc7 = item.status !== 'pago' && dv !== null && dv >= 0 && dv <= 7;
          const isFinal7 = df !== null && df >= 0 && df <= 7;
          if (!isVenc7 && !isFinal7) return false;
        } else if (statusFilter === 'em_aberto') {
          if (item.status === 'pago' || (item.data_vencimento && item.data_vencimento < hojeStr)) return false;
        } else if (statusFilter === 'vencido') {
          if (comp.code !== 'vencido') return false;
        } else if (statusFilter === 'pago') {
          if (comp.code !== 'pago') return false;
        }

        if (categoriaFilter !== 'todas' && item.categoria !== categoriaFilter) return false;

        if (search.trim()) {
          const q = search.toLowerCase();
          const matchDesc = item.descricao?.toLowerCase().includes(q);
          const matchCat = item.categoria?.toLowerCase().includes(q);
          const matchObs = item.observacoes?.toLowerCase().includes(q);
          if (!matchDesc && !matchCat && !matchObs) return false;
        }

        return true;
      }
    });
  }, [groupedList, statusFilter, categoriaFilter, search, hojeStr]);

  // Métricas Globais (Calculadas sobre parcelas filhas + itens standalone para não haver duplicação)
  const metricas = useMemo(() => {
    let totalGeral = 0;
    let totalPago = 0;
    let totalEmAberto = 0;
    let totalVencido = 0;
    let totalAlertas = 0;

    gastos.forEach(g => {
      // Se for a parcela mãe, não soma seu valor individual pois as filhas já representam as parcelas
      if (g.is_parent) return;

      const val = parseFloat(g.valor) || 0;
      const valReal = g.valor_pago_real !== undefined && g.valor_pago_real !== null ? parseFloat(g.valor_pago_real) : val;

      totalGeral += valReal;

      if (g.status === 'pago') {
        totalPago += valReal;
      } else {
        const comp = getComputedStatus(g);
        if (comp.code === 'vencido') {
          totalVencido += val;
        } else {
          totalEmAberto += val;
        }

        const dv = getDaysDiff(g.data_vencimento);
        const df = g.data_final ? getDaysDiff(g.data_final) : null;
        if ((dv !== null && dv >= 0 && dv <= 7) || (df !== null && df >= 0 && df <= 7)) {
          totalAlertas++;
        }
      }
    });

    return { totalGeral, totalPago, totalEmAberto, totalVencido, totalAlertas };
  }, [gastos, hojeStr]);



  const modalCadastro = showModal && (
    <div className="gx-ov" role="dialog" aria-modal="true" aria-label={editingGasto ? 'Editar gasto' : 'Cadastrar novo gasto ou parcelamento'}>
      <div className="gx-modal">
        <div className="gx-mhead">
          <h3>{editingGasto ? 'Editar gasto' : 'Cadastrar novo gasto / parcelamento'}</h3>
          <button type="button" className="adm-ico" onClick={() => setShowModal(false)} title="Fechar" aria-label="Fechar">{GX.close}</button>
        </div>

        <form onSubmit={handleSaveGasto}>
          {/* Seletor de Tipo de Gasto: Simples vs Parcelado */}
          {!editingGasto && (
            <div className="gx-sec">
              <span className="gx-k">Tipo de lançamento</span>
              <div className="gx-types">
                <button type="button" className={`gx-type${tipoCadastro === 'simples' ? ' on' : ''}`} aria-pressed={tipoCadastro === 'simples'} onClick={() => setTipoCadastro('simples')}>
                  <strong>Gasto recorrente contínuo</strong>
                  <span>Ex: Aluguel, Energia, Internet</span>
                </button>
                <button type="button" className={`gx-type${tipoCadastro === 'parcelado' ? ' on' : ''}`} aria-pressed={tipoCadastro === 'parcelado'} onClick={() => setTipoCadastro('parcelado')}>
                  <strong>Parcelamento / parcela mãe</strong>
                  <span>Ex: Equipamento em 3x ou até Mês 12</span>
                </button>
              </div>
            </div>
          )}

          <div className="gx-sec">
            <span className="gx-k">Dados do gasto</span>
            <div className="gx-f">
              <label htmlFor="gx-desc">Descrição da despesa / nome da conta *</label>
              <input id="gx-desc" className="gx-in" type="text" placeholder="Ex: Financiamento Elevador, Aluguel do Galpão, Seguro Oficina" value={descricao} onChange={e => setDescricao(e.target.value)} required />
            </div>
            <div className="gx-grid2">
              <div className="gx-f">
                <label htmlFor="gx-cat">Categoria do gasto</label>
                <select id="gx-cat" className="gx-in" value={categoria} onChange={e => setCategoria(e.target.value)}>
                  {CATEGORIAS.map((cat, i) => (
                    <option key={i} value={cat}>{cat}</option>
                  ))}
                </select>
              </div>
              <div className="gx-f">
                <label htmlFor="gx-val">{tipoCadastro === 'parcelado' ? 'Valor de cada parcela (R$) *' : 'Valor estimado ou fixo (R$) *'}</label>
                <input id="gx-val" className="gx-in gx-num" type="number" step="0.01" placeholder="0.00" value={valor} onChange={e => setValor(e.target.value)} required />
              </div>
            </div>
          </div>

          {/* Se for Parcelamento: opções de definição de término (Data Final ou Qtd Parcelas) */}
          {tipoCadastro === 'parcelado' && !editingGasto && (
            <div className="gx-sec">
              <span className="gx-k">Definição do parcelamento</span>
              <div className="gx-radios" role="radiogroup" aria-label="Definição do parcelamento">
                <label className={modoParcelas === 'data_final' ? 'on' : ''}>
                  <input type="radio" name="modoParcelas" checked={modoParcelas === 'data_final'} onChange={() => setModoParcelas('data_final')} />
                  Até data final (Ex: Mês 12)
                </label>
                <label className={modoParcelas === 'qtd_parcelas' ? 'on' : ''}>
                  <input type="radio" name="modoParcelas" checked={modoParcelas === 'qtd_parcelas'} onChange={() => setModoParcelas('qtd_parcelas')} />
                  Por quantidade de parcelas (Ex: 12x)
                </label>
              </div>

              <div className="gx-grid2">
                <div className="gx-f">
                  <label htmlFor="gx-ini">Data da 1ª parcela (início) *</label>
                  <input id="gx-ini" className="gx-in" type="date" value={dataVencimento} onChange={e => setDataVencimento(e.target.value)} required />
                </div>
                {modoParcelas === 'data_final' ? (
                  <div className="gx-f">
                    <label htmlFor="gx-fim">Data final limite (última parcela) *</label>
                    <input id="gx-fim" className="gx-in" type="date" value={dataFinal} onChange={e => setDataFinal(e.target.value)} required />
                  </div>
                ) : (
                  <div className="gx-f">
                    <label htmlFor="gx-qtd">Quantidade de parcelas *</label>
                    <input id="gx-qtd" className="gx-in gx-num" type="number" min="2" max="120" value={qtdParcelas} onChange={e => setQtdParcelas(e.target.value)} required />
                  </div>
                )}
              </div>

              {/* Prévia dinâmica das parcelas */}
              {datasPrevia.length > 0 && (
                <div className="gx-prev">
                  <strong>
                    Prévia: serão criadas {datasPrevia.length} parcelas sob a parcela mãe (Total: {formatCurrency((parseFloat(valor) || 0) * datasPrevia.length)})
                  </strong>
                  <div className="gx-prev-list">
                    {datasPrevia.map((dt, i) => (
                      <div key={i}>
                        <span>Parcela {i + 1} de {datasPrevia.length}</span>
                        <span className="gx-num">{formatDate(dt)}</span>
                        <span className="gx-num">{formatCurrency(parseFloat(valor) || 0)}</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Se for Gasto Simples: campos normais */}
          {(tipoCadastro === 'simples' || editingGasto) && (
            <div className="gx-sec">
              <span className="gx-k">Prazos</span>
              <div className="gx-grid2">
                <div className="gx-f">
                  <label htmlFor="gx-venc">Data de vencimento *</label>
                  <input id="gx-venc" className="gx-in" type="date" value={dataVencimento} onChange={e => setDataVencimento(e.target.value)} required />
                </div>
                <div className="gx-f">
                  <label htmlFor="gx-final">Data final de término (opcional)</label>
                  <input id="gx-final" className="gx-in" type="date" value={dataFinal} onChange={e => setDataFinal(e.target.value)} />
                </div>
              </div>
            </div>
          )}

          <div className="gx-sec">
            <span className="gx-k">Recorrência e situação</span>
            <div className="gx-grid2">
              <div className="gx-f">
                <label htmlFor="gx-rec">Recorrência</label>
                <select id="gx-rec" className="gx-in" value={recorrencia} onChange={e => setRecorrencia(e.target.value)}>
                  {RECORRENCIAS.map(r => (
                    <option key={r.id} value={r.id}>{r.label}</option>
                  ))}
                </select>
              </div>
              <div className="gx-f">
                <label htmlFor="gx-st">Status inicial</label>
                <select id="gx-st" className="gx-in" value={status} onChange={e => setStatus(e.target.value)}>
                  <option value="em_aberto">Em aberto (automático)</option>
                  <option value="pago">Já pago</option>
                </select>
              </div>
            </div>
            <div className="gx-f">
              <label htmlFor="gx-obs">Observações / detalhes adicionais</label>
              <textarea id="gx-obs" className="gx-in" rows={3} placeholder="Instruções de pagamento, código de barras ou detalhes..." value={observacoes} onChange={e => setObservacoes(e.target.value)} />
            </div>
          </div>

          <div className="gx-foot">
            <button type="button" className="adm-btn-ghost" onClick={() => setShowModal(false)}>Cancelar</button>
            <button type="submit" className="adm-primary">
              {editingGasto ? 'Salvar alterações' : (tipoCadastro === 'parcelado' ? `Gerar ${datasPrevia.length} parcelas agrupadas` : 'Salvar gasto fixo')}
            </button>
          </div>
        </form>
      </div>
    </div>
  );

  const modalPagamento = payingGasto && (
    <div className="gx-ov" role="dialog" aria-modal="true" aria-label="Confirmar pagamento do gasto">
      <div className="gx-modal gx-modal-sm">
        <div className="gx-mhead">
          <h3>Confirmar pagamento do gasto</h3>
          <button type="button" className="adm-ico" onClick={() => setPayingGasto(null)} title="Fechar" aria-label="Fechar">{GX.close}</button>
        </div>

        <div className="gx-sec gx-who">
          <strong>{payingGasto.descricao}</strong>
          <span>Categoria: {payingGasto.categoria}</span>
        </div>

        <form onSubmit={handleConfirmPayGasto}>
          <div className="gx-sec">
            <span className="gx-k">Valor pago</span>
            <div className="gx-f">
              <label htmlFor="gx-real">Valor realmente pago nesta conta (R$) *</label>
              <input id="gx-real" className="gx-in gx-num gx-big" type="number" step="0.01" value={payingValorReal} onChange={e => setPayingValorReal(e.target.value)} required />
              <small className="gx-hint">Para contas com variações (Energia, Água, etc.), digite o valor exato cobrado na fatura.</small>
            </div>
            <div className="gx-chk">
              <input type="checkbox" id="chk-update-estimate" checked={updateDefaultEstimate} onChange={e => setUpdateDefaultEstimate(e.target.checked)} />
              <label htmlFor="chk-update-estimate">Atualizar valor padrão estimado para as próximas recorrências</label>
            </div>
          </div>

          <div className="gx-sec">
            <span className="gx-k">Forma e conta</span>
            <div className="gx-grid2">
              <div className="gx-f">
                <label htmlFor="gx-met">Forma de pagamento</label>
                <select id="gx-met" className="gx-in" value={metodoPagamento} onChange={e => setMetodoPagamento(e.target.value)}>
                  <option value="PIX">PIX</option>
                  <option value="Boleto">Boleto Bancário</option>
                  <option value="Cartão Crédito">Cartão de Crédito</option>
                  <option value="Cartão Débito">Cartão de Débito</option>
                  <option value="Dinheiro">Dinheiro Espécie</option>
                </select>
              </div>
              <div className="gx-f gx-span2">
                <label htmlFor="gx-conta">Conta de saída</label>
                <select id="gx-conta" className="gx-in" value={contaDestino} onChange={e => setContaDestino(e.target.value)}>
                  <option value="Mercado Pago KAIRÓS">Mercado Pago KAIRÓS (Reserva)</option>
                  <option value="Mercado Pago ROMANOS">Mercado Pago ROMANOS (Fundo de Caixa)</option>
                  <option value="Caixa da Empresa">Caixa da Empresa (Cofre/Espécie)</option>
                </select>
              </div>
            </div>
          </div>

          <div className="gx-foot">
            <button type="button" className="adm-btn-ghost" onClick={() => setPayingGasto(null)}>Cancelar</button>
            <button type="submit" className="adm-primary">Confirmar baixa (lançar saída)</button>
          </div>
        </form>
      </div>
    </div>
  );

  return (
    <div className="gx">

      {/* Header com Ações e Alerta de E-mail */}
      <div className="gx-head">
        <div>
          <span className="adm-kicker">GASTOS</span>
          <h2 className="adm-agenda-title">Gastos fixos e recorrentes</h2>
          <p className="gx-sub">Organização de contas a pagar, parcelamentos e vencimentos com status automáticos.</p>
        </div>

        <div className="gx-head-acts">
          <button
            type="button"
            onClick={handleTriggerEmailAlertsManual}
            disabled={sendingAlert}
            className="adm-btn-ghost"
            title="Checa e envia e-mail com as contas que vencem ou encerram em até 7 dias"
          >
            {GX.bell}
            {sendingAlert ? 'Enviando alerta...' : `Notificar vencimentos (${metricas.totalAlertas})`}
          </button>

          <button type="button" onClick={() => handleOpenModal(null)} className="adm-primary">
            + Novo gasto fixo / parcelamento
          </button>
        </div>
      </div>

      {/* Alerta de 7 Dias em Destaque */}
      {metricas.totalAlertas > 0 && (
        <div className="adm-card gx-alert">
          <div className="gx-alert-txt">
            <i className="adm-dot" data-st="alerta7dias" />
            <div>
              <strong>Atenção: {metricas.totalAlertas} conta(s) ou parcela(s) vencem nos próximos 7 dias!</strong>
              <span>O sistema notifica os e-mails dos administradores para garantir o pagamento em dia.</span>
            </div>
          </div>
          <button type="button" className="adm-btn-ghost" onClick={() => setStatusFilter('alerta7dias')}>
            Filtrar vencimentos de 7 dias
          </button>
        </div>
      )}

      {/* Cartão de números: resumo com status automáticos */}
      <div className="adm-stats gx-stats">
        <div className="adm-stat">
          <small>TOTAL DE GASTOS (GERAL)</small>
          <strong className="gx-num">{formatCurrency(metricas.totalGeral)}</strong>
          <span>{gastos.filter(g => !g.is_parent).length} ocorrência(s) programada(s)</span>
        </div>
        <div className="adm-stat">
          <small>TOTAL QUITADO / PAGO</small>
          <strong className="ok gx-num">{formatCurrency(metricas.totalPago)}</strong>
          <span>Contas quitadas e baixadas</span>
        </div>
        <div className="adm-stat">
          <small>EM ABERTO (NO PRAZO)</small>
          <strong className="gx-num">{formatCurrency(metricas.totalEmAberto)}</strong>
          <span>A vencer futuramente</span>
        </div>
        <div className="adm-stat">
          <small>TOTAL VENCIDO</small>
          <strong className="gx-num gx-bad">{formatCurrency(metricas.totalVencido)}</strong>
          <span>Vencimento ultrapassado</span>
        </div>
      </div>

      {/* Barra de Filtros, Busca e Controles da Sanfona */}
      <div className="adm-card gx-filters">
        <div className="gx-frow">
          <div className="gx-f gx-grow">
            <label htmlFor="gx-search">Pesquisar</label>
            <input id="gx-search" className="gx-in" type="text" placeholder="Pesquisar por nome, categoria ou anotação..." value={search} onChange={e => setSearch(e.target.value)} />
          </div>
          <div className="gx-f gx-fcat">
            <label htmlFor="gx-fcat">Categoria</label>
            <select id="gx-fcat" className="gx-in" value={categoriaFilter} onChange={e => setCategoriaFilter(e.target.value)}>
              <option value="todas">Todas as categorias</option>
              {CATEGORIAS.map((cat, i) => (
                <option key={i} value={cat}>{cat}</option>
              ))}
            </select>
          </div>
        </div>

        <div className="adm-chips gx-chips">
          <span className="adm-chips-label">Status</span>
          {[
            ['todos', 'Todos'],
            ['em_aberto', 'Em aberto'],
            ['alerta7dias', 'Vencem em até 7 dias'],
            ['vencido', 'Vencidos'],
            ['pago', 'Pagos']
          ].map(([id, lbl]) => (
            <button key={id} type="button" className={`adm-chip${statusFilter === id ? ' on' : ''}`} aria-pressed={statusFilter === id} onClick={() => setStatusFilter(id)}>
              {lbl}
            </button>
          ))}
          {allParentIds.length > 0 && (
            <span className="gx-expand">
              <button type="button" className="adm-btn-mini" onClick={() => expandAllGroups(allParentIds)} title="Abre todas as sanfonas de parcelas">Expandir todas</button>
              <button type="button" className="adm-btn-mini" onClick={collapseAllGroups} title="Recolhe todas as sanfonas">Recolher todas</button>
            </span>
          )}
        </div>
      </div>

      {/* Tabela de Gastos Fixos com Accordion das Parcelas */}
      {loading ? (
        <div className="adm-card"><div className="adm-empty"><span>Carregando gastos fixos...</span></div></div>
      ) : filteredData.length === 0 ? (
        <div className="adm-card">
          <div className="adm-empty">
            {GX.pin}
            <strong className="gx-empty-t">Nenhum gasto fixo localizado</strong>
            <span>Clique no botão "+ Novo gasto fixo / parcelamento" acima para cadastrar contas.</span>
          </div>
        </div>
      ) : (
        <div className="adm-tablewrap">
          <table className="adm-table gx-table">
            <thead>
              <tr>
                <th>Descrição / estrutura</th>
                <th>Vencimento</th>
                <th>Término / parcelas</th>
                <th>Recorrência</th>
                <th>Valor</th>
                <th>Status</th>
                <th className="gx-r">Ações</th>
              </tr>
            </thead>
            <tbody>
              {filteredData.map((entry) => {
                // =========================================================================
                // RENDERIZAÇÃO 1: PARCELA MÃE (AGRUPAMENTO COM SANFONA / ACCORDION)
                // =========================================================================
                if (entry.isGroup) {
                  const { parent, children, totalParcelas, pagasCount, valorTotal, valorPagoTotal, proximaPendente, statusGeral } = entry;
                  const isExpanded = expandedParents.has(parent.id);
                  const percentualPago = totalParcelas > 0 ? Math.round((pagasCount / totalParcelas) * 100) : 0;

                  return (
                    <React.Fragment key={parent.id}>
                      {/* Linha Mestre da Parcela Mãe */}
                      <tr className={`gx-group${isExpanded ? ' open' : ''}`}>
                        <td>
                          <div className="gx-name">
                            <button
                              type="button"
                              className="adm-btn-mini"
                              onClick={() => toggleAccordion(parent.id)}
                              aria-expanded={isExpanded}
                              title="Clique para descer e ver todas as parcelas deste gasto"
                            >
                              {isExpanded ? 'Recolher' : `Ver ${children.length} parcelas`}
                            </button>
                            <div>
                              <div className="adm-name">{parent.descricao}</div>
                              <div className="adm-meta">
                                <span className="adm-pill adm-pill-sm">{parent.categoria}</span>
                                <span>{pagasCount} de {totalParcelas} pagas ({percentualPago}%)</span>
                              </div>
                            </div>
                          </div>
                          {parent.observacoes && <div className="gx-obs">{parent.observacoes}</div>}
                        </td>

                        <td>
                          {proximaPendente ? (
                            <div>
                              <span className="gx-num gx-strong">{formatDate(proximaPendente.data_vencimento)}</span>
                              <div className="adm-small">Próx: parcela {proximaPendente.parcela_numero || '—'}/{totalParcelas}</div>
                            </div>
                          ) : (
                            <span className="gx-okt">Todas quitadas</span>
                          )}
                        </td>

                        <td>
                          <span className="gx-num">{formatDate(parent.data_final || children[children.length - 1]?.data_vencimento)}</span>
                          <div className="adm-small">Total: {totalParcelas} parcelas</div>
                        </td>

                        <td>
                          <span className="adm-pill adm-pill-sm">{RECORRENCIAS.find(r => r.id === parent.recorrencia)?.label || parent.recorrencia}</span>
                        </td>

                        <td>
                          <strong className="gx-num gx-val">{formatCurrency(valorTotal)}</strong>
                          <div className="adm-small gx-num">{formatCurrency(parent.valor)}/mês</div>
                        </td>

                        <td>
                          <span className="adm-pill" data-st={statusGeral.code}><i className="adm-dot" data-st={statusGeral.code} />{plain(statusGeral.label)}</span>
                        </td>

                        <td className="gx-r">
                          <div className="adm-acts gx-acts">
                            <button type="button" className="adm-ico" onClick={() => toggleAccordion(parent.id)} aria-expanded={isExpanded} title="Abrir / fechar lista de parcelas" aria-label="Abrir ou fechar lista de parcelas">
                              {isExpanded ? GX.up : GX.down}
                            </button>
                            <button type="button" className="adm-ico" onClick={() => handleOpenModal(parent)} title="Editar Grupo de Parcelas" aria-label="Editar grupo de parcelas">{GX.edit}</button>
                            <button type="button" className="adm-ico adm-ico-del" onClick={() => handleDeleteGasto(parent)} title="Excluir Parcela Mãe e todas as parcelas vinculadas" aria-label="Excluir parcela mãe e todas as parcelas vinculadas">{GX.trash}</button>
                          </div>
                        </td>
                      </tr>

                      {/* DESDOBRAMENTO EM SANFONA: SUB-TABELA COM TODAS AS PARCELAS FILHAS */}
                      {isExpanded && (
                        <tr className="gx-sub-row">
                          <td colSpan={7}>
                            <div className="gx-subcard">
                              {/* Header do Accordion com Barra de Progresso */}
                              <div className="gx-subhead">
                                <div>
                                  <strong>Parcelas individuais de "{parent.descricao}"</strong>
                                  <span className="adm-small">
                                    {children.length} parcela(s) programada(s) • Quitado: {formatCurrency(valorPagoTotal)} de {formatCurrency(valorTotal)}
                                  </span>
                                </div>
                                <div className="gx-prog">
                                  <div className="gx-bar"><div style={{ width: `${percentualPago}%` }} /></div>
                                  <span className="gx-num">{percentualPago}% pago</span>
                                </div>
                              </div>

                              {/* Listagem das Parcelas Filhas */}
                              <div className="gx-subscroll">
                                <table className="adm-table gx-subtable">
                                  <thead>
                                    <tr>
                                      <th>Nº parcela</th>
                                      <th>Vencimento</th>
                                      <th>Valor</th>
                                      <th>Status da parcela</th>
                                      <th>Pagamento / destino</th>
                                      <th className="gx-r">Ações da parcela</th>
                                    </tr>
                                  </thead>
                                  <tbody>
                                    {children.map((child, idx) => {
                                      const compChild = getComputedStatus(child);
                                      const isPago = child.status === 'pago';
                                      const valExib = isPago && child.valor_pago_real !== undefined && child.valor_pago_real !== null ? child.valor_pago_real : child.valor;

                                      return (
                                        <tr key={child.id}>
                                          <td>
                                            <strong className="gx-strong">Parcela {child.parcela_numero || (idx + 1)} de {totalParcelas}</strong>
                                            {child.observacoes && <div className="gx-obs">{child.observacoes}</div>}
                                          </td>
                                          <td className="gx-num">{formatDate(child.data_vencimento)}</td>
                                          <td className={`gx-num gx-val${isPago ? ' gx-okt' : ''}`}>{formatCurrency(valExib)}</td>
                                          <td>
                                            <span className="adm-pill" data-st={compChild.code}><i className="adm-dot" data-st={compChild.code} />{plain(compChild.label)}</span>
                                          </td>
                                          <td className="adm-small">
                                            {isPago ? (
                                              <div>
                                                <span className="gx-okt gx-num">Pago em: {formatDate(child.data_pagamento || hojeStr)}</span>
                                                <div>{child.metodo_pagamento || 'PIX'} • {child.conta_destino || 'KAIRÓS'}</div>
                                              </div>
                                            ) : (
                                              <span>Aguardando baixa</span>
                                            )}
                                          </td>
                                          <td className="gx-r">
                                            <div className="adm-acts gx-acts">
                                              <button
                                                type="button"
                                                className="adm-btn-mini"
                                                onClick={() => handleToggleStatusQuick(child)}
                                                title={isPago ? 'Reabrir pendência desta parcela' : 'Dar baixa nesta parcela (lança saída no Caixa)'}
                                              >
                                                {isPago ? 'Reabrir' : 'Pagar'}
                                              </button>
                                              <button type="button" className="adm-ico" onClick={() => handleOpenModal(child)} title="Editar data ou valor desta parcela específica" aria-label="Editar esta parcela">{GX.edit}</button>
                                              <button type="button" className="adm-ico adm-ico-del" onClick={() => handleDeleteGasto(child)} title="Excluir apenas esta parcela" aria-label="Excluir esta parcela">{GX.trash}</button>
                                            </div>
                                          </td>
                                        </tr>
                                      );
                                    })}
                                  </tbody>
                                </table>
                              </div>
                            </div>
                          </td>
                        </tr>
                      )}
                    </React.Fragment>
                  );
                }

                // =========================================================================
                // RENDERIZAÇÃO 2: GASTO FIXO SIMPLES / STANDALONE (SEM PARCELAMENTO)
                // =========================================================================
                const item = entry.item;
                const compStatus = getComputedStatus(item);
                const valorExibicao = item.status === 'pago' && item.valor_pago_real !== undefined && item.valor_pago_real !== null ? item.valor_pago_real : item.valor;
                const diffFinal = item.data_final ? getDaysDiff(item.data_final) : null;
                const isFinalAlerta = diffFinal !== null && diffFinal >= 0 && diffFinal <= 7;

                return (
                  <tr key={item.id}>
                    <td>
                      <div className="adm-name">{item.descricao}</div>
                      <div className="adm-meta"><span className="adm-pill adm-pill-sm">{item.categoria}</span></div>
                      {item.observacoes && <div className="gx-obs">{item.observacoes}</div>}
                    </td>

                    <td className="gx-num gx-strong">{formatDate(item.data_vencimento)}</td>

                    <td>
                      {item.data_final ? (
                        <div>
                          <span className="gx-num">{formatDate(item.data_final)}</span>
                          {isFinalAlerta && (
                            <div className="adm-small gx-warn">Encerra em {diffFinal === 0 ? 'HOJE' : `${diffFinal}d`}</div>
                          )}
                        </div>
                      ) : <span className="gx-mut">Contínuo</span>}
                    </td>

                    <td>
                      <span className="adm-pill adm-pill-sm">{RECORRENCIAS.find(r => r.id === item.recorrencia)?.label || item.recorrencia}</span>
                    </td>

                    <td>
                      <strong className={`gx-num gx-val${item.status === 'pago' ? ' gx-okt' : ''}`}>{formatCurrency(valorExibicao)}</strong>
                      {item.status === 'pago' && item.valor_pago_real !== undefined && item.valor_pago_real !== item.valor && (
                        <div className="adm-small gx-num">Estimado era: {formatCurrency(item.valor)}</div>
                      )}
                    </td>

                    <td>
                      <span className="adm-pill" data-st={compStatus.code} title={compStatus.title}><i className="adm-dot" data-st={compStatus.code} />{plain(compStatus.label)}</span>
                      {item.status === 'pago' && item.data_pagamento && (
                        <div className="adm-small gx-num">Pago em: {formatDate(item.data_pagamento)}</div>
                      )}
                    </td>

                    <td className="gx-r">
                      <div className="adm-acts gx-acts">
                        <button
                          type="button"
                          className="adm-btn-mini"
                          onClick={() => handleToggleStatusQuick(item)}
                          title={item.status === 'pago' ? 'Reabrir pendência (Em Aberto)' : 'Marcar como Pago e confirmar valor real'}
                        >
                          {item.status === 'pago' ? 'Reabrir' : 'Pagar'}
                        </button>
                        <button type="button" className="adm-ico" onClick={() => handleOpenModal(item)} title="Editar Gasto Fixo" aria-label="Editar gasto fixo">{GX.edit}</button>
                        <button type="button" className="adm-ico adm-ico-del" onClick={() => handleDeleteGasto(item)} title="Excluir Gasto Fixo" aria-label="Excluir gasto fixo">{GX.trash}</button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {/* Modais renderizados no body para cobrir a tela inteira */}
      {(modalCadastro || modalPagamento) && createPortal(
        <div className="adm gx gx-portal">
          {modalCadastro}
          {modalPagamento}
        </div>,
        document.body
      )}

    </div>
  );
}

// Apresentação: remove emoji/símbolos iniciais dos rótulos de status
const plain = (s) => String(s || '').replace(/^[^\p{L}\p{N}]+/u, '');

const GxSvg = ({ children, size = 16 }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{children}</svg>
);
const GX = {
  edit: <GxSvg><path d="M4 20h4L19 9l-4-4L4 16v4zM13.5 6.5l4 4" /></GxSvg>,
  trash: <GxSvg><path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3" /></GxSvg>,
  down: <GxSvg><path d="M6 9l6 6 6-6" /></GxSvg>,
  up: <GxSvg><path d="M6 15l6-6 6 6" /></GxSvg>,
  close: <GxSvg><path d="M6 6l12 12M18 6L6 18" /></GxSvg>,
  bell: <GxSvg size={15}><path d="M6 16V11a6 6 0 0 1 12 0v5l1.5 2h-15zM10 20a2 2 0 0 0 4 0" /></GxSvg>,
  pin: <GxSvg size={26}><path d="M12 21s-6-5.5-6-11a6 6 0 0 1 12 0c0 5.5-6 11-6 11z" /><circle cx="12" cy="10" r="2.2" /></GxSvg>,
};
