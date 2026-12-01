import React, { useState, useEffect, useMemo } from 'react';
import { supabase } from '../../lib/supabase';
import EditBudgetModal from './EditBudgetModal';
import { pdf } from '@react-pdf/renderer';
import { ComissaoPDF } from './ComissaoPDF';
import './mecanicos.css';

const MecanicosManager = () => {
  const [subTab, setSubTab] = useState('comissoes'); // 'comissoes' ou 'cadastro'
  const [selectedForEdit, setSelectedForEdit] = useState(null);
  
  // Mecânicos
  const [mecanicos, setMecanicos] = useState([]);
  const [loadingMecanicos, setLoadingMecanicos] = useState(false);
  const [showForm, setShowForm] = useState(false);
  
  // Form de Mecânico
  const [editingId, setEditingId] = useState(null);
  const [nome, setNome] = useState('');
  const [whatsapp, setWhatsapp] = useState('');
  const [cpfPix, setCpfPix] = useState('');
  const [especialidade, setEspecialidade] = useState('');
  const [ativo, setAtivo] = useState(true);
  const [savingMecanico, setSavingMecanico] = useState(false);

  // Filtros de Comissões
  const [selectedMecanicoId, setSelectedMecanicoId] = useState('todos');
  const [selectedMonth, setSelectedMonth] = useState(new Date().toISOString().substring(0, 7)); // 'YYYY-MM'
  const [tipoPeriodo, setTipoPeriodo] = useState('mes'); // 'mes' | 'custom'
  const [dataInicio, setDataInicio] = useState('');
  const [dataFim, setDataFim] = useState('');
  const [orcamentosPagos, setOrcamentosPagos] = useState([]);
  const [loadingComissoes, setLoadingComissoes] = useState(false);
  const [gerandoPDF, setGerandoPDF] = useState(false);

  useEffect(() => {
    fetchMecanicos();

    const channel = supabase
      .channel('mecanicos_realtime_channel')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'mecanicos' }, () => {
        fetchMecanicos();
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'orcamentos' }, () => {
        fetchComissoes();
      })
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, []);

  useEffect(() => {
    if (subTab === 'comissoes') {
      fetchComissoes();
    }
  }, [subTab, selectedMecanicoId, selectedMonth, tipoPeriodo, dataInicio, dataFim]);

  const fetchMecanicos = async () => {
    setLoadingMecanicos(true);
    try {
      const { data, error } = await supabase
        .from('mecanicos')
        .select('*')
        .order('nome', { ascending: true });

      if (error) throw error;
      setMecanicos(data || []);
    } catch (err) {
      console.warn('Erro ao carregar mecânicos:', err.message);
    } finally {
      setLoadingMecanicos(false);
    }
  };

  const extractMecanicosAtribuidos = (item) => {
    if (item.mecanicos_atribuidos && Array.isArray(item.mecanicos_atribuidos) && item.mecanicos_atribuidos.length > 0) {
      return item.mecanicos_atribuidos;
    }
    if (item.avaliacaoSite) {
      try {
        const parsed = typeof item.avaliacaoSite === 'string' ? JSON.parse(item.avaliacaoSite) : item.avaliacaoSite;
        if (parsed?.mecanicos_atribuidos && Array.isArray(parsed.mecanicos_atribuidos) && parsed.mecanicos_atribuidos.length > 0) {
          return parsed.mecanicos_atribuidos;
        }
        if (parsed?.servicos && Array.isArray(parsed.servicos) && parsed.servicos.length > 0) {
          const map = {};
          parsed.servicos.forEach(s => {
            if (s.mecanico_id) {
              const mId = s.mecanico_id;
              const mNome = s.mecanico_nome || 'Mecânico';
              const vCom = parseFloat(s.valor_comissao) || 0;
              if (!map[mId]) {
                map[mId] = { mecanico_id: mId, mecanico_nome: mNome, comissao_tipo: s.comissao_tipo || 'porcentagem', comissao_taxa: s.comissao_taxa || 0, valor_comissao: vCom };
              } else {
                map[mId].valor_comissao += vCom;
              }
            }
          });
          const list = Object.values(map);
          if (list.length > 0) return list;
        }
      } catch (e) {}
    }
    if (item.mecanico_id || item.mecanico_nome) {
      return [{ mecanico_id: item.mecanico_id, mecanico_nome: item.mecanico_nome, comissao_tipo: item.comissao_tipo || 'porcentagem', comissao_taxa: item.comissao_taxa || 0, valor_comissao: item.valor_comissao || 0 }];
    }
    return [];
  };

  const fetchComissoes = async () => {
    setLoadingComissoes(true);
    try {
      const { data, error } = await supabase
        .from('orcamentos')
        .select('*')
        .eq('pago', true)
        .order('data_pagamento', { ascending: false });

      if (error) throw error;

      // Filtrar pelo período selecionado e pelo mecânico selecionado
      const filtrados = (data || []).filter(item => {
        if (!item.data_pagamento) return false;
        
        if (tipoPeriodo === 'mes') {
          if (!item.data_pagamento.startsWith(selectedMonth)) return false;
        } else {
          if (dataInicio && item.data_pagamento < dataInicio) return false;
          if (dataFim && item.data_pagamento > dataFim) return false;
        }
        
        if (selectedMecanicoId === 'todos') return true;

        const atribs = extractMecanicosAtribuidos(item);
        if (item.mecanico_id === selectedMecanicoId) return true;
        return atribs.some(m => m.mecanico_id === selectedMecanicoId);
      });

      setOrcamentosPagos(filtrados);
    } catch (err) {
      console.warn('Erro ao carregar comissões:', err.message);
    } finally {
      setLoadingComissoes(false);
    }
  };

  const handleSaveMecanico = async (e) => {
    e.preventDefault();
    if (!nome.trim()) return;
    setSavingMecanico(true);

    const payload = {
      nome: nome.trim(),
      whatsapp: whatsapp.replace(/\D/g, ''),
      cpf_pix: cpfPix.trim(),
      especialidade: especialidade.trim(),
      ativo
    };

    try {
      if (editingId) {
        const { error } = await supabase.from('mecanicos').update(payload).eq('id', editingId);
        if (error) throw error;
        alert('Mecânico atualizado com sucesso!');
      } else {
        const { error } = await supabase.from('mecanicos').insert([payload]);
        if (error) throw error;
        alert('Mecânico cadastrado com sucesso!');
      }

      resetForm();
      setShowForm(false);
      fetchMecanicos();
    } catch (err) {
      alert('Erro ao salvar mecânico: ' + err.message);
    } finally {
      setSavingMecanico(false);
    }
  };

  const handleEditClick = (m) => {
    setEditingId(m.id);
    setNome(m.nome || '');
    setWhatsapp(m.whatsapp || '');
    setCpfPix(m.cpf_pix || '');
    setEspecialidade(m.especialidade || '');
    setAtivo(m.ativo !== false);
    setShowForm(true);
  };

  const resetForm = () => {
    setEditingId(null);
    setNome('');
    setWhatsapp('');
    setCpfPix('');
    setEspecialidade('');
    setAtivo(true);
  };

  // Cálculos Detalhados do Relatório de Comissões
  const getComissaoDoMecanicoNoOrcamento = (item, mecanicoId) => {
    if (!item) return { valor: 0, taxa: '', nome: '' };
    const atribs = extractMecanicosAtribuidos(item);
    if (mecanicoId !== 'todos') {
      const found = atribs.find(m => m.mecanico_id === mecanicoId);
      if (found) {
        return {
          valor: parseFloat(found.valor_comissao) || 0,
          taxa: found.comissao_tipo === 'porcentagem' ? `${found.comissao_taxa}%` : 'R$ Fixo',
          nome: found.mecanico_nome || 'Mecânico'
        };
      }
      if (item.mecanico_id === mecanicoId) {
        return {
          valor: parseFloat(item.valor_comissao) || 0,
          taxa: item.comissao_tipo === 'porcentagem' ? `${item.comissao_taxa}%` : 'R$ Fixo',
          nome: item.mecanico_nome || 'Mecânico'
        };
      }
      return { valor: 0, taxa: '', nome: '' };
    } else {
      const nomes = atribs.length > 0 ? atribs.map(m => m.mecanico_nome).join(', ') : (item.mecanico_nome || 'Mecânico');
      const taxa = item.comissao_tipo === 'porcentagem' ? `${item.comissao_taxa}%` : 'R$ Fixo';
      return {
        valor: parseFloat(item.valor_comissao) || 0,
        taxa,
        nome: nomes
      };
    }
  };

  const orcamentosComCalculos = useMemo(() => {
    return orcamentosPagos.map(item => {
      const info = getComissaoDoMecanicoNoOrcamento(item, selectedMecanicoId);
      return {
        ...item,
        _valorComissaoCalculada: info.valor,
        _regraComissao: info.taxa,
        _nomeMecanicoCalculado: info.nome
      };
    });
  }, [orcamentosPagos, selectedMecanicoId]);

  const totalMaoObra = orcamentosPagos.reduce((acc, item) => acc + (parseFloat(item.valor_mao_obra) || 0), 0);
  const totalComissao = orcamentosComCalculos.reduce((acc, item) => acc + (parseFloat(item._valorComissaoCalculada) || 0), 0);

  const currentMecanico = useMemo(() => {
    if (selectedMecanicoId === 'todos') {
      return { id: 'todos', nome: 'Todos os Mecânicos' };
    }
    return mecanicos.find(m => m.id === selectedMecanicoId) || { id: selectedMecanicoId, nome: 'Mecânico' };
  }, [selectedMecanicoId, mecanicos]);

  const periodoStr = useMemo(() => {
    if (tipoPeriodo === 'mes') {
      const parts = (selectedMonth || '').split('-');
      if (parts.length === 2) {
        const ano = parseInt(parts[0]);
        const mes = parseInt(parts[1]);
        const ultimoDia = new Date(ano, mes, 0).getDate();
        const mesPad = String(mes).padStart(2, '0');
        return `01/${mesPad}/${ano} a ${ultimoDia}/${mesPad}/${ano}`;
      }
      return selectedMonth;
    } else {
      const dIni = dataInicio ? formatDate(dataInicio) : 'Início';
      const dFim = dataFim ? formatDate(dataFim) : 'Fim';
      return `${dIni} a ${dFim}`;
    }
  }, [tipoPeriodo, selectedMonth, dataInicio, dataFim]);

  const handleGeneratePDF = async (shouldPrint = false) => {
    if (orcamentosComCalculos.length === 0) {
      alert('Não há serviços com comissão no período selecionado para gerar o relatório.');
      return;
    }
    setGerandoPDF(true);
    try {
      const doc = (
        <ComissaoPDF
          mecanico={currentMecanico}
          periodoStr={periodoStr}
          orcamentos={orcamentosComCalculos}
          totalMaoObra={totalMaoObra}
          totalComissao={totalComissao}
          formatCurrency={formatCurrency}
        />
      );
      const blob = await pdf(doc).toBlob();
      const url = URL.createObjectURL(blob);

      if (shouldPrint) {
        const printWindow = window.open(url, '_blank');
        if (printWindow) {
          printWindow.focus();
        } else {
          const link = document.createElement('a');
          link.href = url;
          link.target = '_blank';
          document.body.appendChild(link);
          link.click();
          document.body.removeChild(link);
        }
      } else {
        const link = document.createElement('a');
        link.href = url;
        const nomeMecSanitizado = (currentMecanico.nome || 'Geral').replace(/[^\w\d]/gi, '_');
        const mesSanitizado = (selectedMonth || 'periodo').replace(/[^\w\d]/gi, '_');
        link.download = `Relatorio_Comissao_${nomeMecSanitizado}_${mesSanitizado}.pdf`;
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
        URL.revokeObjectURL(url);
      }
    } catch (err) {
      console.error('Erro ao gerar PDF de comissão:', err);
      alert('Erro ao gerar relatório em PDF: ' + err.message);
    } finally {
      setGerandoPDF(false);
    }
  };

  const formatCurrency = (val) => {
    const num = parseFloat(val) || 0;
    return `R$ ${num.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
  };

  const formatDate = (dateStr) => {
    if (!dateStr) return '-';
    const parts = dateStr.split('-');
    if (parts.length === 3) return `${parts[2]}/${parts[1]}/${parts[0]}`;
    return dateStr;
  };

  const handleDeleteMecanico = async (id, nome) => {
    if (!window.confirm(`Tem certeza que deseja remover o mecânico "${nome}"?`)) return;
    try {
      const { error } = await supabase.from('mecanicos').delete().eq('id', id);
      if (error) throw error;
      alert('Mecânico removido com sucesso!');
      fetchMecanicos();
    } catch (err) {
      alert('Erro ao excluir mecânico: ' + err.message);
    }
  };

  const semDados = orcamentosComCalculos.length === 0;

  return (
    <div className="mec">
      <div className="adm-agenda-head">
        <h2 className="mec-title">👨‍🔧 Mecânicos</h2>
        <p className="mec-sub">Kairós Centro Automotivo • Comissões por período e cadastro da equipe</p>
      </div>

      {/* Sub-Abas e Botão de Adicionar */}
      <div className="mec-bar">
        <div className="mec-tabs">
          <button
            type="button"
            onClick={() => setSubTab('comissoes')}
            className={`adm-chip${subTab === 'comissoes' ? ' on' : ''}`}
          >
            💰 Relatório de Comissões
          </button>
          <button
            type="button"
            onClick={() => setSubTab('cadastro')}
            className={`adm-chip${subTab === 'cadastro' ? ' on' : ''}`}
          >
            👨‍🔧 Cadastro de Mecânicos ({mecanicos.length})
          </button>
        </div>

        {subTab === 'cadastro' && (
          <button
            type="button"
            onClick={() => { resetForm(); setShowForm(!showForm); }}
            className="adm-primary"
          >
            {showForm ? '✖ Fechar Formulário' : '+ Adicionar Mecânico'}
          </button>
        )}
      </div>

      <div className="mec-body">
      {/* ABA 1: RELATÓRIO DE COMISSÕES */}
      {subTab === 'comissoes' && (
        <div>
          {/* Filtros e Ações de Relatório */}
          <div className="adm-card">
            <div className="mec-filters">

              {/* Seleção do Mecânico */}
              <div className="mec-fld">
                <label className="mec-lbl">
                  👨‍🔧 Selecionar Mecânico
                </label>
                <select
                  value={selectedMecanicoId}
                  onChange={e => setSelectedMecanicoId(e.target.value)}
                  className="mec-in"
                >
                  <option value="todos">Todos os Mecânicos (Geral)</option>
                  {mecanicos.map(m => (
                    <option key={m.id} value={m.id}>
                      {m.nome} {m.especialidade ? `(${m.especialidade})` : ''}
                    </option>
                  ))}
                </select>
              </div>

              {/* Modo de Período */}
              <div className="mec-fld auto">
                <label className="mec-lbl">
                  Tipo de Período
                </label>
                <div className="mec-row">
                  <button
                    type="button"
                    onClick={() => setTipoPeriodo('mes')}
                    className={`adm-chip${tipoPeriodo === 'mes' ? ' on' : ''}`}
                  >
                    📅 Mês Fechado
                  </button>
                  <button
                    type="button"
                    onClick={() => setTipoPeriodo('custom')}
                    className={`adm-chip${tipoPeriodo === 'custom' ? ' on' : ''}`}
                  >
                    🗓️ Personalizado
                  </button>
                </div>
              </div>

              {/* Seletor de Mês ou Datas */}
              {tipoPeriodo === 'mes' ? (
                <div className="mec-fld sm">
                  <label className="mec-lbl">
                    Mês de Apuração (01 a 30/31)
                  </label>
                  <input
                    type="month"
                    value={selectedMonth}
                    onChange={e => setSelectedMonth(e.target.value)}
                    className="mec-in"
                  />
                </div>
              ) : (
                <div className="mec-dates">
                  <div>
                    <label className="mec-lbl">Data Inicial</label>
                    <input
                      type="date"
                      value={dataInicio}
                      onChange={e => setDataInicio(e.target.value)}
                      className="mec-in"
                    />
                  </div>
                  <div>
                    <label className="mec-lbl">Data Final</label>
                    <input
                      type="date"
                      value={dataFim}
                      onChange={e => setDataFim(e.target.value)}
                      className="mec-in"
                    />
                  </div>
                </div>
              )}

              {/* Botões de Ação para Imprimir / Salvar PDF */}
              <div className="mec-row">
                <button
                  type="button"
                  disabled={gerandoPDF || semDados}
                  onClick={() => handleGeneratePDF(false)}
                  className="adm-primary"
                  title={semDados ? 'Não há dados para gerar PDF' : 'Baixar relatório em PDF pronto para arquivar ou imprimir'}
                >
                  {gerandoPDF ? '⏳ Gerando...' : '📄 Baixar PDF'}
                </button>

                <button
                  type="button"
                  disabled={gerandoPDF || semDados}
                  onClick={() => handleGeneratePDF(true)}
                  className="mec-btn"
                  title={semDados ? 'Não há dados para imprimir' : 'Abrir relatório formatado para impressão direta'}
                >
                  🖨️ Imprimir
                </button>
              </div>

            </div>

            {/* Informações Rápidas do Mecânico Selecionado */}
            {selectedMecanicoId !== 'todos' && currentMecanico && (
              <div className="mec-benef">
                <span>Beneficiário: <strong>{currentMecanico.nome}</strong></span>
                {currentMecanico.especialidade && <span>• Especialidade: <strong>{currentMecanico.especialidade}</strong></span>}
                {currentMecanico.cpf_pix && <span className="pix">• Chave PIX / CPF: <strong>{currentMecanico.cpf_pix}</strong></span>}
                {currentMecanico.whatsapp && <span className="zap">• WhatsApp: <strong>{currentMecanico.whatsapp}</strong></span>}
              </div>
            )}
          </div>

          {/* Cards de Resumo */}
          <div className="mec-kpis">
            <div className="adm-card mec-kpi">
              <span className="mec-kpi-l">Serviços Pagos</span>
              <h3 className="mec-kpi-v info">{orcamentosComCalculos.length}</h3>
              <span className="mec-kpi-s">Período: {periodoStr}</span>
            </div>

            <div className="adm-card mec-kpi">
              <span className="mec-kpi-l">Total Mão de Obra</span>
              <h3 className="mec-kpi-v ok">{formatCurrency(totalMaoObra)}</h3>
              <span className="mec-kpi-s">Valor bruto dos serviços</span>
            </div>

            <div className="adm-card mec-kpi">
              <span className="mec-kpi-l">
                {selectedMecanicoId === 'todos' ? 'Total Comissões a Pagar (Geral)' : `Comissão de ${currentMecanico.nome}`}
              </span>
              <h3 className="mec-kpi-v warn">{formatCurrency(totalComissao)}</h3>
              <span className="mec-kpi-s warn">
                {selectedMecanicoId === 'todos' ? 'Soma de todos os mecânicos' : 'Valor líquido a pagar'}
              </span>
            </div>
          </div>

          {/* Tabela de Comissões */}
          <div className="adm-card">
            <div className="adm-card-head">
              <div>
                <h4 className="adm-card-title">
                  Detalhamento das Comissões — {periodoStr}
                </h4>
                <p className="adm-card-desc">
                  Beneficiário: <strong className="mec-warnc">{currentMecanico.nome}</strong>
                  {currentMecanico.cpf_pix && ` • PIX: ${currentMecanico.cpf_pix}`}
                </p>
              </div>

              <div className="mec-head-r">
                <button
                  type="button"
                  disabled={gerandoPDF || semDados}
                  onClick={() => handleGeneratePDF(false)}
                  className="mec-btn sm warn"
                >
                  📄 Exportar PDF
                </button>
                <button
                  type="button"
                  disabled={gerandoPDF || semDados}
                  onClick={() => handleGeneratePDF(true)}
                  className="mec-btn sm info"
                >
                  🖨️ Imprimir
                </button>
              </div>
            </div>

            {loadingComissoes ? (
              <p className="mec-msg">Carregando relatórios...</p>
            ) : orcamentosComCalculos.length === 0 ? (
              <div className="mec-empty">
                <p>Nenhum serviço pago localizado para o filtro selecionado.</p>
                <span>Selecione outro período ou mecânico para consultar.</span>
              </div>
            ) : (
              <div className="mec-tw">
                <table className="mec-table">
                  <thead>
                    <tr>
                      <th>Data Baixa</th>
                      <th>Orçamento</th>
                      <th>Cliente / Placa</th>
                      <th>Mecânico / Regra</th>
                      <th>Mão de Obra</th>
                      <th>
                        {selectedMecanicoId === 'todos' ? 'Comissão Total' : `Comissão (${currentMecanico.nome})`}
                      </th>
                      <th>Ações</th>
                    </tr>
                  </thead>
                  <tbody>
                    {orcamentosComCalculos.map((item, idx) => (
                      <tr key={idx}>
                        <td className="d">{formatDate(item.data_pagamento)}</td>
                        <td className="id">#{item.id}</td>
                        <td>
                          <span className="nm">{item.nome || 'Cliente Balcão'}</span>
                          <span className="sb">{item.placa || 'Sem placa'}</span>
                        </td>
                        <td>
                          <div className="mn">
                            👨‍🔧 {item._nomeMecanicoCalculado}
                          </div>
                          <span className="sb">Regra: {item._regraComissao}</span>
                        </td>
                        <td className="mo">{formatCurrency(item.valor_mao_obra)}</td>
                        <td className="cm">
                          {formatCurrency(item._valorComissaoCalculada)}
                        </td>
                        <td>
                          <button
                            type="button"
                            onClick={() => setSelectedForEdit(item)}
                            className="adm-primary"
                            title="Editar comissão ou mecânicos desta nota/orçamento"
                          >
                            ✏️ Editar Comissão
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
            {selectedForEdit && (
              <EditBudgetModal
                atendimento={selectedForEdit}
                onClose={() => setSelectedForEdit(null)}
                onSaveSuccess={() => {
                  setSelectedForEdit(null);
                  fetchComissoes();
                }}
              />
            )}
          </div>
        </div>
      )}

      {/* ABA 2: CADASTRO DE MECÂNICOS */}
      {subTab === 'cadastro' && (
        <div className="mec-stack">

          {/* Formulário quando Aberto */}
          {(showForm || editingId) && (
            <div className="adm-card">
              <div className="mec-form-h">
                <h4 className="adm-card-title">
                  {editingId ? '✏️ Editar Mecânico' : '➕ Novo Mecânico'}
                </h4>
                <button type="button" onClick={() => { resetForm(); setShowForm(false); }} className="mec-x">&times;</button>
              </div>

              <form onSubmit={handleSaveMecanico}>
                <div className="mec-form-grid">
                  <div>
                    <label className="mec-lbl">Nome Completo *</label>
                    <input
                      type="text"
                      required
                      value={nome}
                      onChange={e => setNome(e.target.value)}
                      placeholder="Ex: Carlos Silva"
                      className="mec-in"
                    />
                  </div>

                  <div>
                    <label className="mec-lbl">WhatsApp / Celular</label>
                    <input
                      type="text"
                      value={whatsapp}
                      onChange={e => setWhatsapp(e.target.value)}
                      placeholder="(62) 99999-9999"
                      className="mec-in"
                    />
                  </div>
                </div>

                <div className="mec-form-grid">
                  <div>
                    <label className="mec-lbl">Chave PIX / CPF</label>
                    <input
                      type="text"
                      value={cpfPix}
                      onChange={e => setCpfPix(e.target.value)}
                      placeholder="Para pagamento das comissões"
                      className="mec-in"
                    />
                  </div>

                  <div>
                    <label className="mec-lbl">Especialidade / Cargo</label>
                    <input
                      type="text"
                      value={especialidade}
                      onChange={e => setEspecialidade(e.target.value)}
                      placeholder="Ex: Mecânica Leve / Injeção"
                      className="mec-in"
                    />
                  </div>
                </div>

                <label className="mec-check">
                  <input
                    type="checkbox"
                    checked={ativo}
                    onChange={e => setAtivo(e.target.checked)}
                  />
                  Mecânico Ativo na Oficina
                </label>

                <div className="mec-form-act">
                  <button type="submit" disabled={savingMecanico} className="adm-primary">
                    {savingMecanico ? 'Salvando...' : editingId ? 'Atualizar Mecânico' : 'Salvar Mecânico'}
                  </button>
                  <button type="button" onClick={() => { resetForm(); setShowForm(false); }} className="mec-btn">
                    Cancelar
                  </button>
                </div>
              </form>
            </div>
          )}

          {/* Lista de Mecânicos */}
          <div className="adm-card">
            <div className="adm-card-head">
              <h4 className="adm-card-title">Mecânicos Cadastrados ({mecanicos.length})</h4>
            </div>

            {loadingMecanicos ? (
              <p className="mec-msg">Carregando mecânicos...</p>
            ) : mecanicos.length === 0 ? (
              <p className="mec-msg">Nenhum mecânico cadastrado ainda. Clique em "+ Adicionar Mecânico" acima para cadastrar.</p>
            ) : (
              <div className="mec-list">
                {mecanicos.map(m => (
                  <div key={m.id} className="mec-item">
                    <div className="mec-item-i">
                      <span className="mec-item-n">{m.nome}</span>
                      <span className="mec-item-s">
                        {m.especialidade || 'Mecânico Generalista'}
                      </span>
                      {m.whatsapp && <span className="mec-item-s zap">📱 {m.whatsapp}</span>}
                      {m.cpf_pix && <span className="mec-item-s">PIX: {m.cpf_pix}</span>}
                    </div>

                    <div className="mec-item-r">
                      <span className={`mec-st${m.ativo !== false ? '' : ' off'}`}>
                        {m.ativo !== false ? 'Ativo' : 'Inativo'}
                      </span>
                      <div className="mec-row">
                        <button
                          type="button"
                          onClick={() => handleEditClick(m)}
                          className="mec-btn sm"
                        >
                          ✏️ Editar
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteMecanico(m.id, m.nome)}
                          className="mec-btn sm danger"
                          title="Remover Mecânico"
                        >
                          🗑️ Remover
                        </button>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

        </div>
      )}
      </div>

    </div>
  );
};

export default MecanicosManager;
