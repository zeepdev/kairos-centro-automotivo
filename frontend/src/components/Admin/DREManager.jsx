import { useState, useEffect, useMemo, useCallback } from 'react';
import { createPortal } from 'react-dom';
import './dre.css';
import { supabase } from '../../lib/supabase';
import { pdf } from '@react-pdf/renderer';
import { DREPDF } from './DREPDF';
import PlanejamentoManager from './PlanejamentoManager';
import {
  CATEGORIAS_DRE,
  calcularDRE,
  calcularAnaliseHorizontal,
  calcularComparativoAnual
} from '../../lib/dreCalculator';
import {
  fetchDREClassificacoes,
  saveDREClassificacao,
  saveDREClassificacoesBatch,
  fetchDREFechamento,
  saveDREFechamento,
  reabrirDREFechamento,
  fetchDREAJustes,
  saveDREAJuste,
  deleteDREAJuste
} from '../../lib/dreStorage';
import { mesAtualLocal, deslocarMesesLocal } from '../../lib/dateUtils';

const formatCurrency = (val) => {
  return (parseFloat(val) || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
};

const formatPercent = (val) => {
  const num = parseFloat(val) || 0;
  return num.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + '%';
};

export const DREManager = () => {
  // Estado de Período
  const [selectedMonth, setSelectedMonth] = useState(() => mesAtualLocal());
  const [viewMode, setViewMode] = useState('mensal'); // 'mensal' | 'anual'

  // Aba ativa estilo PNBOX: 'relatorios' | 'projecao_anual' | 'graficos' | 'planejamento'
  const [activeTab, setActiveTab] = useState('relatorios');

  // Dados brutos
  const [orcamentos, setOrcamentos] = useState([]);
  const [fluxoCaixa, setFluxoCaixa] = useState([]);
  const [gastosFixos, setGastosFixos] = useState([]);
  const [classificacoes, setClassificacoes] = useState([]);
  const [ajustes, setAjustes] = useState([]);
  const [fechamento, setFechamento] = useState(null);
  const [loading, setLoading] = useState(true);

  // Accordion de Cards (estilo PNBOX: 1 a 8)
  const [expandedCards, setExpandedCards] = useState({
    '1': true,
    '2': false,
    '3': false,
    '4': false,
    '5': false,
    '6': false,
    '7': false,
    '8': false
  });

  // Drilldown interno por sub-linha
  const [expandedSublines, setExpandedSublines] = useState({});

  // Modais
  const [showClassifyModal, setShowClassifyModal] = useState(false);
  const [showAdjustModal, setShowAdjustModal] = useState(false);
  const [showEscolaModal, setShowEscolaModal] = useState(false);
  const [generatingPdf, setGeneratingPdf] = useState(false);
  const [pendenciaCats, setPendenciaCats] = useState({});

  // Form de Ajuste
  const [novoAjuste, setNovoAjuste] = useState({
    tipo: 'depreciacao',
    descricao: '',
    valor: '',
    categoria_dre: 'DESPESA_ADMINISTRATIVA',
    natureza: 'despesa',
    responsavel: 'Administração'
  });

  // 1. Carregar todos os dados necessários
  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [
        { data: orcData },
        { data: fcData },
        { data: gfData },
        classData,
        fechData,
        ajustData
      ] = await Promise.all([
        supabase.from('orcamentos').select('*'),
        supabase.from('fluxo_caixa').select('*'),
        supabase.from('gastos_fixos').select('*'),
        fetchDREClassificacoes(viewMode === 'mensal' ? selectedMonth : ''),
        fetchDREFechamento(selectedMonth),
        fetchDREAJustes(selectedMonth)
      ]);

      setOrcamentos(orcData || []);
      setFluxoCaixa(fcData || []);
      setGastosFixos(gfData || []);
      setClassificacoes(classData || []);
      setFechamento(fechData || null);
      setAjustes(ajustData || []);
      setPendenciaCats({});
    } catch (err) {
      console.warn('Erro ao carregar dados para a DRE:', err);
    } finally {
      setLoading(false);
    }
  }, [selectedMonth, viewMode]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  // 2. Apuração da DRE em tempo real (ou leitura do fechamento congelado se houver)
  const dreResult = useMemo(() => {
    const periodoAlvo = viewMode === 'mensal' ? selectedMonth : selectedMonth.substring(0, 4);

    if (viewMode === 'mensal' && fechamento && fechamento.status === 'encerrado' && fechamento.dados_dre) {
      return fechamento.dados_dre;
    }

    return calcularDRE({
      orcamentos,
      fluxoCaixa,
      gastosFixos,
      classificacoes,
      ajustes,
      mesAno: periodoAlvo
    });
  }, [orcamentos, fluxoCaixa, gastosFixos, classificacoes, ajustes, selectedMonth, viewMode, fechamento]);

  // 3. DRE do mês anterior (para Análise Horizontal)
  const dreAnterior = useMemo(() => {
    if (viewMode !== 'mensal' || !/^\d{4}-\d{2}$/.test(selectedMonth)) return null;
    const mesAnt = deslocarMesesLocal(selectedMonth, -1);
    return calcularDRE({
      orcamentos,
      fluxoCaixa,
      gastosFixos,
      classificacoes,
      ajustes,
      mesAno: mesAnt
    });
  }, [orcamentos, fluxoCaixa, gastosFixos, classificacoes, ajustes, selectedMonth, viewMode]);

  // Análise Horizontal
  const analiseHorizontal = useMemo(() => {
    return calcularAnaliseHorizontal(dreResult, dreAnterior);
  }, [dreResult, dreAnterior]);

  // Comparativo dos 12 meses do ano
  const comparativoAnual = useMemo(() => {
    const ano = selectedMonth.substring(0, 4);
    return calcularComparativoAnual({
      orcamentos,
      fluxoCaixa,
      gastosFixos,
      classificacoes,
      ajustes,
      ano
    });
  }, [orcamentos, fluxoCaixa, gastosFixos, classificacoes, ajustes, selectedMonth]);

  const mesesAnuais = useMemo(() => (
    Array.isArray(comparativoAnual) ? comparativoAnual : (comparativoAnual?.meses || [])
  ), [comparativoAnual]);

  const totaisAnuais = useMemo(() => {
    if (comparativoAnual && !Array.isArray(comparativoAnual) && comparativoAnual.totais) {
      return comparativoAnual.totais;
    }
    return mesesAnuais.reduce((acc, m) => ({
      receitaBruta: acc.receitaBruta + (m.receitaBruta || 0),
      custosVariaveis: acc.custosVariaveis + (m.custosVariaveis ?? m.custosDiretos ?? 0),
      margemContribuicao: acc.margemContribuicao + (m.margemContribuicao || 0),
      despesasFixas: acc.despesasFixas + (m.despesasFixasEstruturais ?? m.despesasOperacionais ?? 0),
      resultadoOperacional: acc.resultadoOperacional + (m.resultadoOperacional || 0),
      resultadoFinanceiro: acc.resultadoFinanceiro + (m.resultadoFinanceiro || 0),
      lucroLiquido: acc.lucroLiquido + (m.lucroLiquido || 0)
    }), {
      receitaBruta: 0,
      custosVariaveis: 0,
      margemContribuicao: 0,
      despesasFixas: 0,
      resultadoOperacional: 0,
      resultadoFinanceiro: 0,
      lucroLiquido: 0
    });
  }, [comparativoAnual, mesesAnuais]);

  // Alternar expansão de card
  const toggleCard = (cardId) => {
    setExpandedCards(prev => ({ ...prev, [cardId]: !prev[cardId] }));
  };

  const toggleSubline = (key, defaultExpanded = false) => {
    setExpandedSublines(prev => {
      const current = prev[key] === undefined ? defaultExpanded : prev[key];
      return { ...prev, [key]: !current };
    });
  };

  // Navegação de mês (ou ano no modo anual)
  const shiftPeriodo = (delta) => {
    if (viewMode === 'anual') {
      const baseYear = /^\d{4}/.test(selectedMonth)
        ? Number(selectedMonth.slice(0, 4))
        : Number(mesAtualLocal().slice(0, 4));
      setSelectedMonth(String(baseYear + delta));
      return;
    }
    const baseMonth = /^\d{4}-\d{2}$/.test(selectedMonth) ? selectedMonth : mesAtualLocal();
    setSelectedMonth(deslocarMesesLocal(baseMonth, delta));
  };

  const handlePrevMonth = () => shiftPeriodo(-1);
  const handleNextMonth = () => shiftPeriodo(1);

  // Fechar Mês Oficial
  const handleFecharMes = async () => {
    if (!window.confirm(`Deseja encerrar e CONGELAR a DRE de ${selectedMonth}? Isso gerará um registro oficial auditável.`)) {
      return;
    }
    const resp = prompt('Informe seu nome para o registro de encerramento:', 'Rafael Taveira');
    if (!resp) return;

    try {
      const closed = await saveDREFechamento(selectedMonth, dreResult, resp, 'Fechamento contábil mensal gerencial');
      setFechamento(closed);
      alert('✓ Mês encerrado e congelado com sucesso para auditoria contábil!');
    } catch (e) {
      alert('Erro ao fechar mês: ' + e.message);
    }
  };

  // Reabrir Mês
  const handleReabrirMes = async () => {
    if (!window.confirm(`Deseja reabrir a DRE de ${selectedMonth} para novas edições e reclassificações?`)) {
      return;
    }
    try {
      await reabrirDREFechamento(selectedMonth);
      setFechamento(null);
      await loadData();
      alert('✓ Mês reaberto para edição!');
    } catch (e) {
      alert('⚠️ Não foi possível reabrir o mês: ' + (e?.message || e));
    }
  };

  // Salvar Classificação Individual
  const handleClassificarItem = async (item, categoriaNova, socioNovo = null) => {
    const updated = {
      id: item.id,
      origem_tipo: item.id.startsWith('fc_saida') ? 'fluxo_caixa_saida' : (item.id.startsWith('fc_entrada') ? 'fluxo_caixa_entrada' : 'gasto_fixo'),
      origem_id: item.id,
      origem_ref: item.origem,
      descricao: item.descricao,
      valor: item.valor,
      categoria_dre: categoriaNova,
      subcategoria_dre: CATEGORIAS_DRE[categoriaNova]?.nome || categoriaNova,
      socio_nome: socioNovo,
      mes_competencia: selectedMonth,
      status: 'classificado'
    };

    try {
      await saveDREClassificacao(updated);
      setClassificacoes(prev => {
        const next = prev.filter(c => c.id !== updated.id);
        next.push(updated);
        return next;
      });
      return true;
    } catch (e) {
      alert('⚠️ Não foi possível salvar a classificação: ' + (e?.message || e));
      return false;
    }
  };

  // Aceitar todas as sugestões automáticas em lote
  const handleAprovarSugestoes = async () => {
    const lote = dreResult.pendencias.map(p => ({
      id: p.id,
      origem_tipo: p.id.startsWith('fc_saida') ? 'fluxo_caixa_saida' : 'fluxo_caixa_entrada',
      origem_id: p.id,
      origem_ref: p.origem,
      descricao: p.descricao,
      valor: p.valor,
      categoria_dre: p.categoria_dre !== 'PENDENTE' ? p.categoria_dre : 'DESPESA_ADMINISTRATIVA',
      subcategoria_dre: p.subcategoria_dre,
      socio_nome: p.socio_nome,
      mes_competencia: selectedMonth,
      status: 'classificado'
    }));

    try {
      await saveDREClassificacoesBatch(lote);
      await loadData();
      alert('✓ Todas as pendências foram classificadas com base nas sugestões!');
    } catch (e) {
      alert('⚠️ Não foi possível aprovar as sugestões: ' + (e?.message || e));
    }
  };

  // Criar Ajuste
  const handleCriarAjuste = async (e) => {
    e.preventDefault();
    if (!novoAjuste.descricao || !novoAjuste.valor) {
      alert('Preencha a descrição e o valor do ajuste.');
      return;
    }

    try {
      await saveDREAJuste({
        mes_ano: selectedMonth,
        tipo: novoAjuste.tipo,
        descricao: novoAjuste.descricao,
        valor: parseFloat(novoAjuste.valor) || 0,
        categoria_dre: novoAjuste.categoria_dre,
        natureza: novoAjuste.natureza,
        responsavel: novoAjuste.responsavel
      });

      setNovoAjuste({
        tipo: 'depreciacao',
        descricao: '',
        valor: '',
        categoria_dre: 'DESPESA_ADMINISTRATIVA',
        natureza: 'despesa',
        responsavel: 'Administração'
      });
      setShowAdjustModal(false);
      loadData();
    } catch (err) {
      alert('⚠️ Não foi possível salvar o ajuste contábil: ' + (err?.message || err));
    }
  };

  // Deletar Ajuste
  const handleRemoverAjuste = async (id) => {
    if (!window.confirm('Remover este ajuste contábil?')) return;
    try {
      await deleteDREAJuste(id);
      loadData();
    } catch (err) {
      alert('⚠️ Não foi possível remover o ajuste contábil: ' + (err?.message || err));
    }
  };

  // Exportar PDF
  const handleExportPDF = async () => {
    setGeneratingPdf(true);
    try {
      const blob = await pdf(<DREPDF dreData={dreResult} emitidoPor="Administração Kairós" />).toBlob();
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `DRE_Kairos_${selectedMonth}.pdf`;
      link.click();
      URL.revokeObjectURL(url);
    } catch (e) {
      console.error('Erro ao gerar PDF da DRE:', e);
      alert('Erro ao gerar PDF: ' + e.message);
    } finally {
      setGeneratingPdf(false);
    }
  };

  const isEncerrado = fechamento && fechamento.status === 'encerrado';

  // Extração dos Blocos PNBOX
  const ind = dreResult.indicadores || {};
  const recBruta = ind.receitaBruta || 0;
  const recLiquida = ind.receitaLiquida || 0;
  
  // Linhas internas da DRE
  const lRecBruta = (dreResult.linhasDRE || []).find(l => l.id === '1');
  const lDeducoes = (dreResult.linhasDRE || []).find(l => l.id === '2');
  const lCustosVar = (dreResult.linhasDRE || []).find(l => l.id === '4');
  const lDespFixas = (dreResult.linhasDRE || []).find(l => l.id === '6');
  const lResFin = (dreResult.linhasDRE || []).find(l => l.id === '8');

  const totCustosVariaveis = lCustosVar?.valor || 0;
  const totCustosFixos = ind.despesasFixasEstruturais || lDespFixas?.valor || 0;
  const margemContrib = ind.margemContribuicao || 0;
  const resOperacional = ind.resultadoOperacional || 0;
  const resFinanceiro = ind.resultadoFinanceiro || 0;
  const lucroLiq = ind.lucroLiquido || 0;
  const saldoRetido = ind.saldoLucroRetido || 0;
  const distLucros = ind.totalDistribuicaoLucros || 0;

  // Percentuais de Análise Vertical (baseados na Receita Total ou Líquida)
  const percRecBruta = 100.0;
  const percCustosVar = recBruta > 0 ? (totCustosVariaveis / recBruta) * 100 : 0;
  const percMargemContrib = recBruta > 0 ? (margemContrib / recBruta) * 100 : 0;
  const percCustosFixos = recBruta > 0 ? (totCustosFixos / recBruta) * 100 : 0;
  const percResOperacional = recBruta > 0 ? (resOperacional / recBruta) * 100 : 0;
  const percLucroLiq = recBruta > 0 ? (lucroLiq / recBruta) * 100 : 0;

  const renderVariacaoHorizontal = (varObj) => {
    if (!varObj || !varObj.percentual) return null;
    const positivo = varObj.nominal >= 0;
    return (
      <span className={`dre-hvar ${positivo ? 'up' : 'down'}`}>
        {positivo ? '▲ +' : '▼ '}{varObj.percentual.toFixed(1)}% vs mês ant.
      </span>
    );
  };

  return (
    <div className="adm dre">
      <div className="dre-bar">
        <div className="dre-seg" role="group" aria-label="Período">
          <button type="button" className="dre-seg-btn" onClick={handlePrevMonth} title="Mês Anterior" aria-label="Mês anterior">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><path d="m15 18-6-6 6-6"/></svg>
          </button>
          <input
            className="dre-month"
            type={viewMode === 'mensal' ? 'month' : 'number'}
            value={viewMode === 'mensal' ? selectedMonth : selectedMonth.substring(0, 4)}
            onChange={(e) => setSelectedMonth(e.target.value)}
          />
          <button type="button" className="dre-seg-btn" onClick={handleNextMonth} title="Próximo Mês" aria-label="Próximo mês">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><path d="m9 18 6-6-6-6"/></svg>
          </button>
        </div>

        <div className="dre-seg" role="group" aria-label="Visão">
          <button
            type="button"
            className={`dre-seg-btn dre-seg-txt${viewMode === 'mensal' ? ' on' : ''}`}
            onClick={() => {
              if (!/^\d{4}-\d{2}$/.test(selectedMonth)) {
                const atual = mesAtualLocal();
                const ano = /^\d{4}$/.test(selectedMonth) ? selectedMonth : atual.slice(0, 4);
                setSelectedMonth(`${ano}-${atual.slice(5, 7)}`);
              }
              setViewMode('mensal');
            }}
          >
            Mensal
          </button>
          <button type="button" className={`dre-seg-btn dre-seg-txt${viewMode === 'anual' ? ' on' : ''}`} onClick={() => setViewMode('anual')}>Anual</button>
        </div>

        <div className="dre-bar-acts">
          <button type="button" className="adm-btn-ghost" onClick={() => setShowEscolaModal(true)} title="Aprenda a analisar a DRE e seus indicadores">
            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M4 5a2 2 0 0 1 2-2h13v16H6a2 2 0 0 0-2 2z"/><path d="M4 21V5"/></svg>
            Guia DRE
          </button>
          <button type="button" className="adm-btn-ghost" onClick={handleExportPDF} disabled={generatingPdf} title="Exportar DRE em PDF">
            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M12 3v12m0 0-4-4m4 4 4-4"/><path d="M4 17v3h16v-3"/></svg>
            {generatingPdf ? 'Gerando...' : 'PDF'}
          </button>
          <button type="button" className="adm-btn-ghost" onClick={() => setShowAdjustModal(true)} title="Lançar Depreciação ou Ajustes">
            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M4 6h10M18 6h2M4 12h2M10 12h10M4 18h12"/><circle cx="16" cy="6" r="2"/><circle cx="8" cy="12" r="2"/><circle cx="18" cy="18" r="2"/></svg>
            Ajustes
          </button>
        </div>

        {isEncerrado ? (
          <div className="dre-status">
            <span className="adm-pill"><span className="adm-dot" />Encerrado</span>
            <button type="button" className="adm-btn-ghost" onClick={handleReabrirMes} title="Clique para reabrir este mês">Reabrir mês</button>
          </div>
        ) : (
          <div className="dre-status">
            <span className="adm-pill"><span className="adm-dot" data-pay="ok" />Em aberto</span>
            <button type="button" className="adm-primary" onClick={handleFecharMes} title="Encerrar e congelar a DRE oficial do mês">Fechar mês</button>
          </div>
        )}
      </div>

      <div className="dre-tabs" role="tablist">
        {[['relatorios', 'Relatórios'], ['projecao_anual', 'Projeção Anual'], ['graficos', 'Gráficos'], ['planejamento', 'Metas & Planejamento']].map(([k, label]) => (
          <button key={k} type="button" role="tab" aria-selected={activeTab === k} className={`adm-chip${activeTab === k ? ' on' : ''}`} onClick={() => setActiveTab(k)}>{label}</button>
        ))}
      </div>

      <div className="dre-body">

        {loading && (
          <div className="adm-card" style={{ padding: '12px 18px', fontSize: '.84rem', color: 'var(--adm-muted)' }}>
            Carregando demonstrativo e lançamentos do período...
          </div>
        )}

        {dreResult.pendencias && dreResult.pendencias.length > 0 && activeTab === 'relatorios' && (
          <div className="adm-card dre-alert">
            <div className="dre-alert-txt">
              <span className="adm-dot" data-pay="pend" />
              <div>
                <strong>{dreResult.pendencias.length} lançamento(s) aguardando confirmação contábil</strong>
                <span>O sistema sugeriu classificações automáticas. Você pode revisar ou aprovar tudo com um clique.</span>
              </div>
            </div>
            <div className="dre-alert-acts">
              <button type="button" className="adm-btn-ghost" onClick={() => setShowClassifyModal(true)}>Revisar</button>
              <button type="button" className="adm-primary" onClick={handleAprovarSugestoes}>Aprovar sugestões</button>
            </div>
          </div>
        )}

        {activeTab === 'relatorios' && (
          <div className="adm-stats dre-stats">
            <div className="adm-stat">
              <small>RECEITA</small>
              <strong className="dre-num ok">{formatCurrency(recBruta)}</strong>
              <span>Receita bruta do período</span>
              {viewMode === 'mensal' && renderVariacaoHorizontal(analiseHorizontal?.receitaBruta)}
            </div>
            <div className="adm-stat">
              <small>CUSTOS</small>
              <strong className="dre-num bad">{formatCurrency(totCustosVariaveis + totCustosFixos)}</strong>
              <span>Variáveis + fixos</span>
            </div>
            <div className="adm-stat">
              <small>LUCRO LÍQUIDO</small>
              <strong className={`dre-num ${lucroLiq >= 0 ? 'ok' : 'bad'}`}>{formatCurrency(lucroLiq)}</strong>
              <span>Resultado do exercício</span>
              {viewMode === 'mensal' && renderVariacaoHorizontal(analiseHorizontal?.lucroLiquido)}
            </div>
            <div className="adm-stat">
              <small>MARGEM</small>
              <strong className={`dre-num ${lucroLiq >= 0 ? 'ok' : 'bad'}`}>{formatPercent(percLucroLiq)}</strong>
              <span>Lucro sobre a receita bruta</span>
            </div>
          </div>
        )}

        {/* ========================================================
            TAB 1: RELATÓRIOS (CARDS PNBOX: 1 A 8)
           ======================================================== */}
        {activeTab === 'relatorios' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
            
            {/* CARD 1: 1. RECEITA TOTAL */}
            <PNBoxCard
              numero="1"
              titulo="1. Receita Total"
              valor={recBruta}
              percentual={percRecBruta}
              isExpanded={expandedCards['1']}
              onToggle={() => toggleCard('1')}
              emptySubtitle="Aguardando o preenchimento das ferramentas de Capital de Giro e de Receita para gerar o resultado"
              hasData={recBruta > 0}
            >
              <div style={{ padding: '0 24px 20px' }}>
                <div style={{ background: 'rgba(255,255,255,0.04)', borderRadius: '8px', border: '1px solid rgba(255,255,255,0.14)', overflow: 'hidden' }}>
                  <SubLineRow
                    nome="Receita de Mão de Obra (Serviços Mecânicos Concluídos)"
                    valor={lRecBruta?.sublinhas?.find(s => s.nome.includes('Mão de Obra'))?.valor || 0}
                    totalBase={recBruta}
                    itens={lRecBruta?.sublinhas?.find(s => s.nome.includes('Mão de Obra'))?.itens}
                    subKey="rec_mo"
                    isExpanded={expandedSublines['rec_mo']}
                    onToggle={() => toggleSubline('rec_mo')}
                  />
                  <SubLineRow
                    nome="Receita de Venda de Peças Faturadas"
                    valor={lRecBruta?.sublinhas?.find(s => s.nome.includes('Peças'))?.valor || 0}
                    totalBase={recBruta}
                    itens={lRecBruta?.sublinhas?.find(s => s.nome.includes('Peças'))?.itens}
                    subKey="rec_pecas"
                    isExpanded={expandedSublines['rec_pecas']}
                    onToggle={() => toggleSubline('rec_pecas')}
                  />
                  <SubLineRow
                    nome="(-) Deduções e Tributos sobre Serviços (Simples / ISS)"
                    valor={-(lDeducoes?.valor || 0)}
                    totalBase={recBruta}
                    isDeducao={true}
                    itens={lDeducoes?.sublinhas?.[0]?.itens}
                    subKey="deducoes"
                    isExpanded={expandedSublines['deducoes']}
                    onToggle={() => toggleSubline('deducoes')}
                  />
                  <div className="dre-tot-row" style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    padding: '14px 20px',
                    background: 'rgba(255,255,255,0.07)',
                    borderTop: '2px solid rgba(255,255,255,0.14)',
                    fontWeight: '700',
                    fontSize: '0.92rem',
                    color: '#ffffff'
                  }}>
                    <span>(=) Receita Operacional Líquida</span>
                    <div className="dre-sub-vals">
                      <span style={{ color: '#ffffff' }}>{formatCurrency(recLiquida)}</span>
                      <span style={{ color: '#c9c9d1', fontSize: '0.85rem', minWidth: '60px', textAlign: 'right' }}>
                        {formatPercent(recBruta > 0 ? (recLiquida / recBruta) * 100 : 0)}
                      </span>
                    </div>
                  </div>
                </div>
              </div>
            </PNBoxCard>

            {/* CARD 2: 2. CUSTOS VARIÁVEIS TOTAIS */}
            <PNBoxCard
              numero="2"
              titulo="2. Custos Variáveis Totais"
              valor={totCustosVariaveis}
              percentual={percCustosVar}
              isExpanded={expandedCards['2']}
              onToggle={() => toggleCard('2')}
              emptySubtitle="Aguardando o preenchimento das ferramentas de Custos dos Produtos, Mercadorias e Serviços Vendidos e de Outros Custos Variáveis para gerar o resultado"
              hasData={totCustosVariaveis > 0}
            >
              <div style={{ padding: '0 24px 20px' }}>
                <div style={{ background: 'rgba(255,255,255,0.04)', borderRadius: '8px', border: '1px solid rgba(255,255,255,0.14)', overflow: 'hidden' }}>
                  {(lCustosVar?.sublinhas || []).map((sub, sIdx) => (
                    <SubLineRow
                      key={sIdx}
                      nome={sub.nome}
                      valor={sub.valor}
                      totalBase={recBruta}
                      itens={sub.itens}
                      subKey={`cv_${sIdx}`}
                      isExpanded={expandedSublines[`cv_${sIdx}`]}
                      onToggle={() => toggleSubline(`cv_${sIdx}`)}
                    />
                  ))}
                  <div className="dre-tot-row" style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    padding: '14px 20px',
                    background: 'rgba(255,255,255,0.07)',
                    borderTop: '2px solid rgba(255,255,255,0.14)',
                    fontWeight: '700',
                    fontSize: '0.92rem',
                    color: '#ffffff'
                  }}>
                    <span>Subtotal de Custos Variáveis (CMV / CSP)</span>
                    <div className="dre-sub-vals">
                      <span style={{ color: '#ff5a4d' }}>-{formatCurrency(totCustosVariaveis)}</span>
                      <span style={{ color: '#c9c9d1', fontSize: '0.85rem', minWidth: '60px', textAlign: 'right' }}>
                        {formatPercent(percCustosVar)}
                      </span>
                    </div>
                  </div>
                </div>
              </div>
            </PNBoxCard>

            {/* CARD 3: 3. MARGEM DE CONTRIBUIÇÃO (?) */}
            <PNBoxCard
              numero="3"
              titulo="3. Margem de Contribuição"
              valor={margemContrib}
              percentual={percMargemContrib}
              isExpanded={expandedCards['3']}
              onToggle={() => toggleCard('3')}
              hasTooltip={true}
              tooltipText="A Margem de Contribuição representa quanto sobra da receita bruta/líquida após pagar os custos variáveis (peças e comissões) para cobrir os custos fixos da oficina e gerar lucro."
              emptySubtitle="Aguardando o preenchimento da ferramenta de Custos Fixos para gerar o resultado"
              hasData={margemContrib > 0 || recBruta > 0}
            >
              <div style={{ padding: '0 24px 20px' }}>
                <div style={{ background: 'rgba(255,255,255,0.04)', padding: '16px 20px', borderRadius: '8px', border: '1px solid rgba(255,255,255,0.14)' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '10px' }}>
                    <div>
                      <div style={{ fontSize: '0.85rem', color: '#c9c9d1', fontWeight: '600' }}>
                        Fórmula Contábil:
                      </div>
                      <div style={{ fontSize: '0.9rem', color: '#ffffff', fontWeight: 'bold', marginTop: '4px' }}>
                        Receita Líquida ({formatCurrency(recLiquida)}) — Custos Variáveis ({formatCurrency(totCustosVariaveis)}) = <span style={{ color: '#22e07a' }}>{formatCurrency(margemContrib)}</span>
                      </div>
                    </div>
                    <div style={{ textAlign: 'right' }}>
                      <div style={{ fontSize: '0.78rem', color: '#c9c9d1' }}>Índice de Margem de Contribuição:</div>
                      <div style={{ fontSize: '1.2rem', fontWeight: '800', color: '#22e07a' }}>
                        {formatPercent(ind.margemContribuicaoPercent)}
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </PNBoxCard>

            {/* CARD 4: 4. CUSTOS FIXOS TOTAIS */}
            <PNBoxCard
              numero="4"
              titulo="4. Custos Fixos Totais"
              valor={totCustosFixos}
              percentual={percCustosFixos}
              isExpanded={expandedCards['4']}
              onToggle={() => toggleCard('4')}
              emptySubtitle="Aguardando o preenchimento das ferramentas listadas nos blocos acima para gerar o resultado"
              hasData={totCustosFixos > 0}
            >
              <div style={{ padding: '0 24px 20px' }}>
                <div style={{ background: 'rgba(255,255,255,0.04)', borderRadius: '8px', border: '1px solid rgba(255,255,255,0.14)', overflow: 'hidden' }}>
                  {(lDespFixas?.sublinhas || []).map((sub, sIdx) => (
                    <SubLineRow
                      key={sIdx}
                      nome={sub.nome}
                      valor={sub.valor}
                      totalBase={recBruta}
                      itens={sub.itens}
                      subKey={`cf_${sIdx}`}
                      isExpanded={expandedSublines[`cf_${sIdx}`]}
                      onToggle={() => toggleSubline(`cf_${sIdx}`)}
                    />
                  ))}
                  <div className="dre-tot-row" style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    padding: '14px 20px',
                    background: 'rgba(255,255,255,0.07)',
                    borderTop: '2px solid rgba(255,255,255,0.14)',
                    fontWeight: '700',
                    fontSize: '0.92rem',
                    color: '#ffffff'
                  }}>
                    <span>Subtotal de Custos Fixos e Operacionais</span>
                    <div className="dre-sub-vals">
                      <span style={{ color: '#ff5a4d' }}>-{formatCurrency(totCustosFixos)}</span>
                      <span style={{ color: '#c9c9d1', fontSize: '0.85rem', minWidth: '60px', textAlign: 'right' }}>
                        {formatPercent(percCustosFixos)}
                      </span>
                    </div>
                  </div>
                </div>
              </div>
            </PNBoxCard>

            {/* CARD 5: 5. RESULTADO OPERACIONAL (?) */}
            <PNBoxCard
              numero="5"
              titulo="5. Resultado Operacional"
              valor={resOperacional}
              percentual={percResOperacional}
              isExpanded={expandedCards['5']}
              onToggle={() => toggleCard('5')}
              hasTooltip={true}
              tooltipText="O Resultado Operacional (EBITDA / LAJIDA) mede o desempenho puro da operação da oficina antes de despesas financeiras, tarifas bancárias e retiradas dos sócios."
              emptySubtitle="Aguardando o preenchimento das ferramentas listadas nos blocos acima para gerar o resultado"
              hasData={resOperacional !== 0 || recBruta > 0}
            >
              <div style={{ padding: '0 24px 20px' }}>
                <div style={{ background: 'rgba(255,255,255,0.04)', padding: '16px 20px', borderRadius: '8px', border: '1px solid rgba(255,255,255,0.14)' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '10px' }}>
                    <div>
                      <div style={{ fontSize: '0.85rem', color: '#c9c9d1', fontWeight: '600' }}>
                        Cálculo Operacional:
                      </div>
                      <div style={{ fontSize: '0.9rem', color: '#ffffff', fontWeight: 'bold', marginTop: '4px' }}>
                        Margem de Contribuição ({formatCurrency(margemContrib)}) — Custos Fixos ({formatCurrency(totCustosFixos)}) = <span style={{ color: resOperacional >= 0 ? '#22e07a' : '#ff5a4d' }}>{formatCurrency(resOperacional)}</span>
                      </div>
                    </div>
                    <div style={{ textAlign: 'right' }}>
                      <div style={{ fontSize: '0.78rem', color: '#c9c9d1' }}>Margem Operacional:</div>
                      <div style={{ fontSize: '1.2rem', fontWeight: '800', color: resOperacional >= 0 ? '#22e07a' : '#ff5a4d' }}>
                        {formatPercent(ind.margemOperacionalPercent)}
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </PNBoxCard>

            {/* CARD 6: 6. RESULTADO FINANCEIRO */}
            <PNBoxCard
              numero="6"
              titulo="6. Resultado Financeiro"
              valor={resFinanceiro}
              percentual={recBruta > 0 ? (resFinanceiro / recBruta) * 100 : 0}
              isExpanded={expandedCards['6']}
              onToggle={() => toggleCard('6')}
              emptySubtitle="Tarifas bancárias, taxas de cartão, juros e rendimentos auferidos"
              hasData={resFinanceiro !== 0}
            >
              <div style={{ padding: '0 24px 20px' }}>
                <div style={{ background: 'rgba(255,255,255,0.04)', borderRadius: '8px', border: '1px solid rgba(255,255,255,0.14)', overflow: 'hidden' }}>
                  {(lResFin?.sublinhas || []).map((sub, sIdx) => (
                    <SubLineRow
                      key={sIdx}
                      nome={sub.nome}
                      valor={sub.valor}
                      totalBase={recBruta}
                      itens={sub.itens}
                      subKey={`rf_${sIdx}`}
                      isExpanded={expandedSublines[`rf_${sIdx}`]}
                      onToggle={() => toggleSubline(`rf_${sIdx}`)}
                    />
                  ))}
                  {(!lResFin?.sublinhas || lResFin.sublinhas.length === 0) && (
                    <div style={{ padding: '16px 20px', color: '#c9c9d1', fontSize: '0.85rem' }}>
                      Nenhuma tarifa ou receita financeira registrada no período.
                    </div>
                  )}
                </div>
              </div>
            </PNBoxCard>

            {/* CARD 7: 7. LUCRO LÍQUIDO DO EXERCÍCIO */}
            <PNBoxCard
              numero="7"
              titulo="7. Lucro Líquido do Exercício"
              valor={lucroLiq}
              percentual={percLucroLiq}
              isExpanded={expandedCards['7']}
              onToggle={() => toggleCard('7')}
              hasTooltip={true}
              tooltipText="Lucro real definitivo gerado pela oficina após todas as receitas, deduções, custos, despesas estruturais e resultado financeiro."
              emptySubtitle="Resultado final do período contábil"
              hasData={lucroLiq !== 0 || recBruta > 0}
              isDestaque={true}
              destaqueCor={lucroLiq >= 0 ? '#22e07a' : '#ff5a4d'}
            >
              <div style={{ padding: '0 24px 20px' }}>
                <div style={{ background: lucroLiq >= 0 ? 'rgba(16, 185, 129, 0.06)' : 'rgba(239, 68, 68, 0.06)', padding: '18px 20px', borderRadius: '8px', border: `1px solid ${lucroLiq >= 0 ? 'rgba(16, 185, 129, 0.25)' : 'rgba(239, 68, 68, 0.25)'}` }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '12px' }}>
                    <div>
                      <div style={{ fontSize: '0.85rem', color: '#c9c9d1', fontWeight: '600' }}>
                        Resultado Final Consolidado:
                      </div>
                      <div style={{ fontSize: '1.4rem', fontWeight: '800', color: lucroLiq >= 0 ? '#22e07a' : '#ff5a4d', marginTop: '4px' }}>
                        {formatCurrency(lucroLiq)} <span style={{ fontSize: '0.9rem', fontWeight: '600' }}>({formatPercent(ind.margemLiquidaPercent)} de margem líquida sobre a receita líquida)</span>
                      </div>
                    </div>
                    
                    {/* Conciliação com Caixa */}
                    <div style={{ background: '#1d1d21', padding: '10px 14px', borderRadius: '6px', border: '1px solid rgba(255,255,255,0.14)', fontSize: '0.8rem' }}>
                      <div style={{ color: '#c9c9d1' }}>Conciliação com o Caixa Físico:</div>
                      <div style={{ color: '#ffffff', fontWeight: 'bold', marginTop: '2px' }}>
                        Movimentado no Caixa: {formatCurrency(dreResult.conciliacao?.resultadoCaixa || 0)}
                      </div>
                      <div style={{ color: '#c9c9d1', fontSize: '0.72rem', marginTop: '2px' }}>
                        Diferença Competência vs Caixa: {formatCurrency(dreResult.conciliacao?.diferenca || 0)}
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </PNBoxCard>

            {/* CARD 8: 8. SÓCIOS & LUCRO RETIDO */}
            <PNBoxCard
              numero="8"
              titulo="8. Movimentações dos Sócios & Lucro Retido"
              valor={saldoRetido}
              percentual={recBruta > 0 ? (saldoRetido / recBruta) * 100 : 0}
              isExpanded={expandedCards['8']}
              onToggle={() => toggleCard('8')}
              emptySubtitle="Retiradas de lucros pelos sócios, pró-labore e saldo final de reserva retido na empresa"
              hasData={true}
            >
              <div style={{ padding: '0 24px 20px' }}>
                <div style={{ background: 'rgba(255,255,255,0.04)', borderRadius: '8px', border: '1px solid rgba(255,255,255,0.14)', overflow: 'hidden' }}>
                  
                  {/* Cabeçalho explicativo */}
                  <div style={{ padding: '14px 20px', borderBottom: '1px solid rgba(255,255,255,0.14)', background: 'rgba(255,255,255,0.07)', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '8px' }}>
                    <div>
                      <div style={{ fontWeight: '700', fontSize: '0.9rem', color: '#ffffff' }}>
                        Rastreabilidade por Sócio — De onde saiu e pra onde foi o dinheiro:
                      </div>
                      <div style={{ fontSize: '0.76rem', color: '#c9c9d1', marginTop: '2px' }}>
                        Detalhamento exato de cada retirada, pró-labore e conta bancária de origem
                      </div>
                    </div>
                    <span style={{ fontSize: '0.78rem', color: '#c9c9d1', fontWeight: '600', background: '#1d1d21', padding: '3px 10px', borderRadius: '4px', border: '1px solid rgba(255,255,255,0.14)' }}>
                      Total Retirado: <strong style={{ color: '#ff5a4d' }}>-{formatCurrency(distLucros)}</strong>
                    </span>
                  </div>

                  {/* Detalhamento por Sócio */}
                  {Object.entries(dreResult.socios || {}).map(([socioNome, dadosSocio]) => {
                    const totalSocioRetirado = (dadosSocio.distribuicao || 0) + (dadosSocio.proLabore || 0) - (dadosSocio.aporte || 0);
                    const temMovimentacao = (dadosSocio.itens || []).length > 0;
                    const isSocioExpanded = expandedSublines[`socio_${socioNome}`] !== false; // padrão aberto para máxima transparência

                    return (
                      <div key={socioNome} style={{ borderBottom: '1px solid rgba(255,255,255,0.14)' }}>
                        <div style={{
                          display: 'flex',
                          justifyContent: 'space-between',
                          alignItems: 'center',
                          padding: '12px 20px',
                          background: temMovimentacao ? '#1d1d21' : 'rgba(255,255,255,0.04)',
                          flexWrap: 'wrap',
                          gap: '10px'
                        }}>
                          <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                            <div style={{
                              width: '34px',
                              height: '34px',
                              borderRadius: '50%',
                              background: 'rgba(255,255,255,0.07)',
                              color: '#c9c9d1',
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'center',
                              fontWeight: '800',
                              fontSize: '0.9rem',
                              border: '1px solid #c9c9d1'
                            }}>
                              {socioNome.substring(0, 1)}
                            </div>
                            <div>
                              <div style={{ fontWeight: '700', color: '#ffffff', fontSize: '0.92rem' }}>
                                Sócio(a): {socioNome}
                              </div>
                              <div style={{ fontSize: '0.74rem', color: '#c9c9d1', display: 'flex', gap: '10px', flexWrap: 'wrap', marginTop: '2px' }}>
                                <span>Distribuição de Lucro: <strong style={{ color: '#ff5a4d' }}>{formatCurrency(dadosSocio.distribuicao || 0)}</strong></span>
                                {dadosSocio.proLabore > 0 && (
                                  <span>• Pró-Labore: <strong style={{ color: '#9a9aa6' }}>{formatCurrency(dadosSocio.proLabore)}</strong></span>
                                )}
                                {dadosSocio.aporte > 0 && (
                                  <span>• Aporte: <strong style={{ color: '#22e07a' }}>{formatCurrency(dadosSocio.aporte)}</strong></span>
                                )}
                              </div>
                            </div>
                          </div>

                          <div style={{ display: 'flex', alignItems: 'center', gap: '16px' }}>
                            <div style={{ textAlign: 'right' }}>
                              <div style={{ fontSize: '0.72rem', color: '#c9c9d1' }}>Total do Sócio no Mês:</div>
                              <div style={{ fontWeight: '800', color: '#ff5a4d', fontSize: '0.98rem' }}>
                                -{formatCurrency(totalSocioRetirado)}
                              </div>
                            </div>
                            {temMovimentacao && (
                              <button
                                onClick={() => toggleSubline(`socio_${socioNome}`, true)}
                                style={{
                                  background: isSocioExpanded ? 'rgba(255,255,255,0.07)' : 'rgba(255,255,255,0.07)',
                                  color: isSocioExpanded ? '#c9c9d1' : '#c9c9d1',
                                  border: '1px solid',
                                  borderColor: isSocioExpanded ? '#9a9aa6' : '#c9c9d1',
                                  borderRadius: '6px',
                                  padding: '4px 10px',
                                  fontSize: '0.74rem',
                                  fontWeight: '600',
                                  cursor: 'pointer'
                                }}
                              >
                                {isSocioExpanded ? '▲ Ocultar' : `▼ Ver ${(dadosSocio.itens || []).length} saídas`}
                              </button>
                            )}
                          </div>
                        </div>

                        {/* Detalhe das retiradas do sócio */}
                        {isSocioExpanded && temMovimentacao && (
                          <div style={{ background: 'rgba(255,255,255,0.04)', padding: '12px 20px', borderTop: '1px dashed rgba(255,255,255,0.14)' }}>
                            <div style={{ fontSize: '0.74rem', color: '#c9c9d1', fontWeight: '700', marginBottom: '8px', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
                              Comprovante de saídas registradas para {socioNome}:
                            </div>
                            <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                              {dadosSocio.itens.map((it, iIdx) => (
                                <div
                                  key={iIdx}
                                  style={{
                                    display: 'flex',
                                    justifyContent: 'space-between',
                                    alignItems: 'center',
                                    padding: '9px 12px',
                                    background: '#1d1d21',
                                    borderRadius: '6px',
                                    border: '1px solid rgba(255,255,255,0.14)',
                                    fontSize: '0.8rem',
                                    flexWrap: 'wrap',
                                    gap: '8px'
                                  }}
                                >
                                  <div>
                                    <div style={{ fontWeight: '700', color: '#ffffff' }}>{it.descricao}</div>
                                    <div style={{ display: 'flex', gap: '8px', fontSize: '0.73rem', color: '#c9c9d1', marginTop: '3px', alignItems: 'center', flexWrap: 'wrap' }}>
                                      <span>{it.data ? it.data.split('-').reverse().join('/') : 'Data n/d'}</span>
                                      <span>•</span>
                                      <span style={{
                                        background: it.conta?.includes('KAIRÓS') ? 'rgba(255,255,255,0.07)' : (it.conta?.includes('ROMANOS') ? 'rgba(255,255,255,0.07)' : 'rgba(255,255,255,0.07)'),
                                        color: it.conta?.includes('KAIRÓS') ? '#c9c9d1' : (it.conta?.includes('ROMANOS') ? '#c9c9d1' : '#c9c9d1'),
                                        padding: '1px 7px',
                                        borderRadius: '4px',
                                        fontWeight: '700',
                                        border: '1px solid rgba(255,255,255,0.04)'
                                      }}>
                                        Saiu de: {it.conta || 'Caixa Geral'}
                                      </span>
                                      <span>•</span>
                                      <span style={{ color: '#c9c9d1', fontWeight: '500' }}>
                                        {it.subcategoria_dre || (it.categoria_dre === 'PRO_LABORE_SOCIOS' ? 'Pró-Labore' : 'Distribuição de Lucro')}
                                      </span>
                                    </div>
                                  </div>
                                  <strong style={{ color: '#ff5a4d', fontSize: '0.9rem' }}>
                                    -{formatCurrency(it.valor)}
                                  </strong>
                                </div>
                              ))}
                            </div>
                          </div>
                        )}
                        {!temMovimentacao && (
                          <div style={{ padding: '8px 20px', color: '#c9c9d1', fontSize: '0.76rem', fontStyle: 'italic' }}>
                            Nenhuma retirada ou pró-labore registrado para {socioNome} neste período.
                          </div>
                        )}
                      </div>
                    );
                  })}

                  {/* Resumo Consolidado de Retenção */}
                  <div style={{ padding: '16px 20px', background: 'rgba(255,255,255,0.07)', borderTop: '2px solid rgba(255,255,255,0.14)' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px', fontSize: '0.88rem' }}>
                      <span style={{ color: '#c9c9d1' }}>Total de Distribuição de Lucros Retirada:</span>
                      <strong style={{ color: '#ff5a4d' }}>-{formatCurrency(distLucros)}</strong>
                    </div>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontWeight: '800', fontSize: '0.96rem' }}>
                      <span style={{ color: '#ffffff' }}>(=) Saldo de Lucro Retido / Reinvestido na Oficina:</span>
                      <strong style={{ color: saldoRetido >= 0 ? '#22e07a' : '#ff5a4d', fontSize: '1.15rem' }}>
                        {formatCurrency(saldoRetido)}
                      </strong>
                    </div>
                  </div>

                </div>
              </div>
            </PNBoxCard>

          </div>
        )}

        {/* ========================================================
            TAB 2: PROJEÇÃO ANUAL (ESTILO PNBOX TABELA 12 MESES)
           ======================================================== */}
        {activeTab === 'projecao_anual' && (
          <div style={{ background: '#1d1d21', borderRadius: '10px', border: '1px solid rgba(255,255,255,0.14)', overflow: 'hidden', boxShadow: '0 1px 3px rgba(255,255,255,0.04)' }}>
            <div style={{ padding: '20px 24px', borderBottom: '1px solid rgba(255,255,255,0.14)', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '10px' }}>
              <div>
                <h3 style={{ margin: 0, color: '#ffffff', fontSize: '1.15rem', fontWeight: '700' }}>
                  Projeção Anual — Demonstração de Resultados ({selectedMonth.substring(0, 4)})
                </h3>
                <span style={{ fontSize: '0.82rem', color: '#c9c9d1' }}>
                  Visão consolidada mês a mês de Janeiro a Dezembro pelo regime de competência
                </span>
              </div>
            </div>

            <div style={{ overflowX: 'auto' }}>
              <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.85rem', textAlign: 'right' }}>
                <thead>
                  <tr style={{ background: 'rgba(255,255,255,0.04)', borderBottom: '2px solid rgba(255,255,255,0.14)', color: '#c9c9d1' }}>
                    <th className="dre-proj-sticky" style={{ textAlign: 'left', padding: '12px 18px', fontWeight: '700', position: 'sticky', left: 0, background: '#202024', zIndex: 1 }}>
                      Estrutura de Resultados
                    </th>
                    {['Jan', 'Fev', 'Mar', 'Abr', 'Mai', 'Jun', 'Jul', 'Ago', 'Set', 'Out', 'Nov', 'Dez'].map((mNome, idx) => (
                      <th key={idx} style={{ padding: '12px 14px', fontWeight: '700', minWidth: '105px' }}>
                        {mNome}
                      </th>
                    ))}
                    <th style={{ padding: '12px 18px', fontWeight: '800', minWidth: '130px', background: 'rgba(255,255,255,0.07)', color: '#ffffff' }}>
                      Total Anual
                    </th>
                  </tr>
                </thead>
                <tbody>
                  
                  {/* Linha 1: Receita Total */}
                  <tr style={{ borderBottom: '1px solid rgba(255,255,255,0.07)' }}>
                    <td style={{ textAlign: 'left', padding: '12px 18px', fontWeight: '700', color: '#ffffff', position: 'sticky', left: 0, background: '#1d1d21' }}>
                      1. Receita Total
                    </td>
                    {mesesAnuais.map((m, idx) => (
                      <td key={idx} style={{ padding: '12px 14px', color: '#ffffff', fontWeight: '600' }}>
                        {formatCurrency(m.receitaBruta || 0)}
                      </td>
                    ))}
                    <td style={{ padding: '12px 18px', fontWeight: '800', background: 'rgba(255,255,255,0.04)', color: '#ffffff' }}>
                      {formatCurrency(totaisAnuais.receitaBruta || 0)}
                    </td>
                  </tr>

                  {/* Linha 2: Custos Variáveis */}
                  <tr style={{ borderBottom: '1px solid rgba(255,255,255,0.07)' }}>
                    <td style={{ textAlign: 'left', padding: '12px 18px', color: '#c9c9d1', position: 'sticky', left: 0, background: '#1d1d21' }}>
                      2. (-) Custos Variáveis
                    </td>
                    {mesesAnuais.map((m, idx) => (
                      <td key={idx} style={{ padding: '12px 14px', color: '#ff5a4d' }}>
                        -{formatCurrency(m.custosVariaveis ?? m.custosDiretos ?? 0)}
                      </td>
                    ))}
                    <td style={{ padding: '12px 18px', fontWeight: '700', background: 'rgba(255,255,255,0.04)', color: '#ff5a4d' }}>
                      -{formatCurrency(totaisAnuais.custosVariaveis || 0)}
                    </td>
                  </tr>

                  {/* Linha 3: Margem de Contribuição */}
                  <tr style={{ borderBottom: '1px solid rgba(255,255,255,0.14)', background: 'rgba(59, 130, 246, 0.03)' }}>
                    <td style={{ textAlign: 'left', padding: '12px 18px', fontWeight: '700', color: '#e3e3e8', position: 'sticky', left: 0, background: '#202024' }}>
                      3. (=) Margem de Contribuição
                    </td>
                    {mesesAnuais.map((m, idx) => (
                      <td key={idx} style={{ padding: '12px 14px', color: '#e3e3e8', fontWeight: '700' }}>
                        {formatCurrency(m.margemContribuicao || 0)}
                      </td>
                    ))}
                    <td style={{ padding: '12px 18px', fontWeight: '800', background: 'rgba(255,255,255,0.14)', color: '#e3e3e8' }}>
                      {formatCurrency(totaisAnuais.margemContribuicao || 0)}
                    </td>
                  </tr>

                  {/* Linha 4: Custos Fixos */}
                  <tr style={{ borderBottom: '1px solid rgba(255,255,255,0.07)' }}>
                    <td style={{ textAlign: 'left', padding: '12px 18px', color: '#c9c9d1', position: 'sticky', left: 0, background: '#1d1d21' }}>
                      4. (-) Custos Fixos Totais
                    </td>
                    {mesesAnuais.map((m, idx) => (
                      <td key={idx} style={{ padding: '12px 14px', color: '#ff5a4d' }}>
                        -{formatCurrency(m.despesasFixasEstruturais ?? m.despesasOperacionais ?? 0)}
                      </td>
                    ))}
                    <td style={{ padding: '12px 18px', fontWeight: '700', background: 'rgba(255,255,255,0.04)', color: '#ff5a4d' }}>
                      -{formatCurrency(totaisAnuais.despesasFixas || 0)}
                    </td>
                  </tr>

                  {/* Linha 5: Resultado Operacional */}
                  <tr style={{ borderBottom: '1px solid rgba(255,255,255,0.07)' }}>
                    <td style={{ textAlign: 'left', padding: '12px 18px', fontWeight: '600', color: '#ffffff', position: 'sticky', left: 0, background: '#1d1d21' }}>
                      5. (=) Resultado Operacional (EBITDA)
                    </td>
                    {mesesAnuais.map((m, idx) => {
                      const ro = m.resultadoOperacional || 0;
                      return (
                        <td key={idx} style={{ padding: '12px 14px', fontWeight: '600', color: ro >= 0 ? '#ffffff' : '#ff5a4d' }}>
                          {formatCurrency(ro)}
                        </td>
                      );
                    })}
                    <td style={{ padding: '12px 18px', fontWeight: '800', background: 'rgba(255,255,255,0.04)', color: '#ffffff' }}>
                      {formatCurrency(totaisAnuais.resultadoOperacional || 0)}
                    </td>
                  </tr>

                  {/* Linha 6: Resultado Financeiro */}
                  <tr style={{ borderBottom: '1px solid rgba(255,255,255,0.07)' }}>
                    <td style={{ textAlign: 'left', padding: '12px 18px', color: '#c9c9d1', position: 'sticky', left: 0, background: '#1d1d21' }}>
                      6. (+/-) Resultado Financeiro
                    </td>
                    {mesesAnuais.map((m, idx) => (
                      <td key={idx} style={{ padding: '12px 14px', color: '#c9c9d1' }}>
                        {formatCurrency(m.resultadoFinanceiro || 0)}
                      </td>
                    ))}
                    <td style={{ padding: '12px 18px', background: 'rgba(255,255,255,0.04)', color: '#c9c9d1' }}>
                      {formatCurrency(totaisAnuais.resultadoFinanceiro || 0)}
                    </td>
                  </tr>

                  {/* Linha 7: Lucro Líquido */}
                  <tr style={{ borderBottom: '2px solid rgba(255,255,255,0.14)', background: 'rgba(255,255,255,0.04)' }}>
                    <td style={{ textAlign: 'left', padding: '14px 18px', fontWeight: '800', fontSize: '0.92rem', color: '#ffffff', position: 'sticky', left: 0, background: '#202024' }}>
                      7. (=) Lucro Líquido do Exercício
                    </td>
                    {mesesAnuais.map((m, idx) => {
                      const ll = m.lucroLiquido || 0;
                      return (
                        <td key={idx} style={{ padding: '14px 14px', fontWeight: '800', color: ll >= 0 ? '#22e07a' : '#ff5a4d' }}>
                          {formatCurrency(ll)}
                        </td>
                      );
                    })}
                    <td style={{ padding: '14px 18px', fontWeight: '900', background: 'rgba(255,255,255,0.14)', color: (totaisAnuais.lucroLiquido || 0) >= 0 ? '#22e07a' : '#ff5a4d' }}>
                      {formatCurrency(totaisAnuais.lucroLiquido || 0)}
                    </td>
                  </tr>

                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* ========================================================
            TAB 3: GRÁFICOS (VISÃO EXECUTIVA PNBOX)
           ======================================================== */}
        {activeTab === 'graficos' && (
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(360px, 1fr))', gap: '20px' }}>
            
            {/* Gráfico 1: Ponto de Equilíbrio Operacional */}
            <div style={{ background: '#1d1d21', borderRadius: '10px', padding: '24px', border: '1px solid rgba(255,255,255,0.14)', boxShadow: '0 1px 3px rgba(255,255,255,0.04)' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px' }}>
                <h4 style={{ margin: 0, color: '#ffffff', fontSize: '1rem', fontWeight: '700' }}>
                  Ponto de Equilíbrio Operacional
                </h4>
                <span style={{ fontSize: '0.75rem', background: 'rgba(255,255,255,0.07)', color: '#e3e3e8', padding: '3px 8px', borderRadius: '4px', fontWeight: 'bold' }}>
                  Meta de Sobrevivência
                </span>
              </div>
              <p style={{ margin: '0 0 16px 0', fontSize: '0.82rem', color: '#c9c9d1' }}>
                Faturamento mínimo necessário no mês para cobrir 100% dos custos fixos e variáveis sem prejuízo.
              </p>
              
              <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '8px', fontSize: '0.85rem' }}>
                <span>Faturamento Realizado: <strong>{formatCurrency(recLiquida)}</strong></span>
                <span>Meta Equilíbrio: <strong>{formatCurrency(ind.pontoEquilibrio || 0)}</strong></span>
              </div>

              {/* Barra de Progresso do Ponto de Equilíbrio */}
              {(() => {
                const pe = ind.pontoEquilibrio || 0;
                const percAtingido = pe > 0 ? Math.min(200, (recLiquida / pe) * 100) : 0;
                const superou = recLiquida >= pe && pe > 0;
                return (
                  <div>
                    <div style={{ width: '100%', height: '14px', background: 'rgba(255,255,255,0.14)', borderRadius: '7px', overflow: 'hidden', position: 'relative' }}>
                      <div style={{
                        width: `${Math.min(100, percAtingido)}%`,
                        height: '100%',
                        background: superou ? '#22e07a' : '#f5a524',
                        transition: 'width 0.4s ease'
                      }} />
                    </div>
                    <div style={{ marginTop: '8px', display: 'flex', justifyContent: 'space-between', fontSize: '0.78rem', fontWeight: 'bold' }}>
                      <span style={{ color: superou ? '#22e07a' : '#c9c9d1' }}>
                        {superou ? '✓ Ponto de Equilíbrio Atingido! (Operação no Lucro)' : `Falta ${formatCurrency(Math.max(0, pe - recLiquida))} para o equilíbrio`}
                      </span>
                      <span style={{ color: '#c9c9d1' }}>{percAtingido.toFixed(1)}%</span>
                    </div>
                  </div>
                );
              })()}
            </div>

            {/* Gráfico 2: Composição das Margens */}
            <div style={{ background: '#1d1d21', borderRadius: '10px', padding: '24px', border: '1px solid rgba(255,255,255,0.14)', boxShadow: '0 1px 3px rgba(255,255,255,0.04)' }}>
              <h4 style={{ margin: '0 0 16px 0', color: '#ffffff', fontSize: '1rem', fontWeight: '700' }}>
                Composição das Margens Estratégicas
              </h4>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
                <div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.82rem', marginBottom: '4px' }}>
                    <span style={{ color: '#c9c9d1', fontWeight: '600' }}>Margem Bruta</span>
                    <strong style={{ color: '#ffffff' }}>{formatPercent(ind.margemBrutaPercent)}</strong>
                  </div>
                  <div style={{ width: '100%', height: '8px', background: 'rgba(255,255,255,0.14)', borderRadius: '4px', overflow: 'hidden' }}>
                    <div style={{ width: `${Math.min(100, Math.max(0, ind.margemBrutaPercent || 0))}%`, height: '100%', background: '#9a9aa6' }} />
                  </div>
                </div>

                <div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.82rem', marginBottom: '4px' }}>
                    <span style={{ color: '#c9c9d1', fontWeight: '600' }}>Margem de Contribuição</span>
                    <strong style={{ color: '#ffffff' }}>{formatPercent(ind.margemContribuicaoPercent)}</strong>
                  </div>
                  <div style={{ width: '100%', height: '8px', background: 'rgba(255,255,255,0.14)', borderRadius: '4px', overflow: 'hidden' }}>
                    <div style={{ width: `${Math.min(100, Math.max(0, ind.margemContribuicaoPercent || 0))}%`, height: '100%', background: '#6e6e78' }} />
                  </div>
                </div>

                <div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.82rem', marginBottom: '4px' }}>
                    <span style={{ color: '#c9c9d1', fontWeight: '600' }}>Margem Líquida</span>
                    <strong style={{ color: lucroLiq >= 0 ? '#22e07a' : '#ff5a4d' }}>{formatPercent(ind.margemLiquidaPercent)}</strong>
                  </div>
                  <div style={{ width: '100%', height: '8px', background: 'rgba(255,255,255,0.14)', borderRadius: '4px', overflow: 'hidden' }}>
                    <div style={{ width: `${Math.min(100, Math.max(0, ind.margemLiquidaPercent || 0))}%`, height: '100%', background: lucroLiq >= 0 ? '#22e07a' : '#ff5a4d' }} />
                  </div>
                </div>
              </div>
            </div>

            {/* Gráfico 3: Mix por Especialidade / Atividade */}
            <div style={{ background: '#1d1d21', borderRadius: '10px', padding: '24px', border: '1px solid rgba(255,255,255,0.14)', boxShadow: '0 1px 3px rgba(255,255,255,0.04)', gridColumn: '1 / -1' }}>
              <h4 style={{ margin: '0 0 16px 0', color: '#ffffff', fontSize: '1rem', fontWeight: '700' }}>
                Faturamento por Atividade Operacional da Oficina
              </h4>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '12px' }}>
                {(dreResult.atividades || []).map((atv, aIdx) => (
                  <div key={aIdx} style={{ background: 'rgba(255,255,255,0.04)', padding: '14px', borderRadius: '8px', border: '1px solid rgba(255,255,255,0.14)' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '6px' }}>
                      <strong style={{ color: '#ffffff', fontSize: '0.85rem' }}>{atv.nome}</strong>
                    </div>
                    <div style={{ fontSize: '1.1rem', fontWeight: '800', color: '#e3e3e8' }}>
                      {formatCurrency(atv.faturamento)}
                    </div>
                    <div style={{ fontSize: '0.75rem', color: '#c9c9d1', marginTop: '2px' }}>
                      {formatPercent(atv.percentual)} do faturamento total
                    </div>
                  </div>
                ))}
              </div>
            </div>

          </div>
        )}

        {/* ========================================================
            TAB 4: METAS & PLANEJAMENTO
           ======================================================== */}
        {activeTab === 'planejamento' && (
          <PlanejamentoManager />
        )}

      </div>

      {/* ========================================================
          MODAIS: AJUSTES, ESCOLA PNBOX, CLASSIFICAÇÃO
         ======================================================== */}

      {(showEscolaModal || showAdjustModal || showClassifyModal) && createPortal(<div className="adm dre">
      {/* MODAL: ESCOLA PNBOX (GUIA DE INTERPRETAÇÃO DA DRE) */}
      {showEscolaModal && (
        <div 
          role="dialog"
          aria-modal="true"
          onClick={() => setShowEscolaModal(false)}
          style={{
            position: 'fixed',
            top: 0, left: 0, width: '100vw', height: '100vh',
            backgroundColor: 'rgba(0,0,0,0.72)',
            backdropFilter: 'blur(4px)',
            display: 'flex', alignItems: 'center', justifyContent: 'center',
            zIndex: 99999, padding: '20px'
          }}
        >
          <div 
            onClick={(e) => e.stopPropagation()}
            style={{
              backgroundColor: '#1d1d21',
              borderRadius: '14px',
              maxWidth: '680px',
              width: '100%',
              maxHeight: '90vh',
              display: 'flex',
              flexDirection: 'column',
              boxShadow: '0 25px 50px -12px rgba(0, 0, 0, 0.25)',
              overflow: 'hidden'
            }}
          >
            <div style={{ padding: '20px 24px', borderBottom: '1px solid rgba(255,255,255,0.14)', color: '#fff', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                <div>
                  <h3 style={{ margin: 0, fontSize: '1.15rem', fontWeight: 'bold' }}>Guia da DRE</h3>
                  <div style={{ fontSize: '0.78rem', color: '#c9c9d1' }}>Como interpretar os resultados da sua oficina mecânica</div>
                </div>
              </div>
              <button onClick={() => setShowEscolaModal(false)} style={{ background: 'transparent', border: 'none', color: '#fff', fontSize: '1.2rem', cursor: 'pointer' }}>✕</button>
            </div>

            <div style={{ padding: '24px', overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: '16px', fontSize: '0.88rem', color: '#ffffff', lineHeight: 1.5 }}>
              <div style={{ background: 'rgba(255,255,255,0.04)', padding: '14px', borderRadius: '8px', borderLeft: '4px solid #e3170a' }}>
                <strong style={{ color: '#ffffff' }}>1. Receita Total:</strong> Total de vendas de serviços e peças geradas pela oficina no mês pelo regime de competência.
              </div>
              <div style={{ background: 'rgba(255,255,255,0.04)', padding: '14px', borderRadius: '8px', borderLeft: '4px solid #ff5a4d' }}>
                <strong style={{ color: '#ffffff' }}>2. Custos Variáveis:</strong> Gastos que aumentam ou diminuem de acordo com o volume de carros atendidos (peças aplicadas no conserto e comissões dos mecânicos).
              </div>
              <div style={{ background: 'rgba(255,255,255,0.04)', padding: '14px', borderRadius: '8px', borderLeft: '4px solid #6e6e78' }}>
                <strong style={{ color: '#ffffff' }}>3. Margem de Contribuição:</strong> Quanto a venda de serviços e peças realmente contribui para pagar as contas fixas da oficina e dar lucro aos sócios.
              </div>
              <div style={{ background: 'rgba(255,255,255,0.04)', padding: '14px', borderRadius: '8px', borderLeft: '4px solid #f5a524' }}>
                <strong style={{ color: '#ffffff' }}>4. Custos Fixos Totais:</strong> Despesas que existem mesmo que a oficina não atenda nenhum carro (aluguel do galpão, contador, internet, IPTU, pró-labore fixo).
              </div>
              <div style={{ background: 'rgba(255,255,255,0.04)', padding: '14px', borderRadius: '8px', borderLeft: '4px solid #22e07a' }}>
                <strong style={{ color: '#ffffff' }}>5. Ponto de Equilíbrio:</strong> É o faturamento exato onde a oficina não tem lucro nem prejuízo (zero a zero). Todo real faturado acima deste ponto é lucro puro!
              </div>
            </div>

            <div style={{ padding: '14px 24px', borderTop: '1px solid rgba(255,255,255,0.14)', background: 'rgba(255,255,255,0.04)', textAlign: 'right' }}>
              <button 
                onClick={() => setShowEscolaModal(false)}
                className="adm-primary"
              >
                Entendi!
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL: AJUSTES CONTÁBEIS */}
      {showAdjustModal && (
        <div 
          role="dialog"
          aria-modal="true"
          onClick={() => setShowAdjustModal(false)}
          style={{
            position: 'fixed',
            top: 0, left: 0, width: '100vw', height: '100vh',
            backgroundColor: 'rgba(0,0,0,0.72)',
            backdropFilter: 'blur(4px)',
            display: 'flex', alignItems: 'center', justifyContent: 'center',
            zIndex: 99999, padding: '20px'
          }}
        >
          <div 
            onClick={(e) => e.stopPropagation()}
            style={{
              backgroundColor: '#1d1d21',
              borderRadius: '14px',
              maxWidth: '560px',
              width: '100%',
              maxHeight: '90vh',
              display: 'flex',
              flexDirection: 'column',
              boxShadow: '0 25px 50px -12px rgba(0, 0, 0, 0.25)',
              overflow: 'hidden'
            }}
          >
            <div style={{ padding: '20px 24px', borderBottom: '1px solid rgba(255,255,255,0.14)', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <h4 style={{ margin: 0, color: '#ffffff', fontSize: '1.1rem', fontWeight: 'bold' }}>
                Lançar Ajuste Contábil Auditável ({selectedMonth})
              </h4>
              <button onClick={() => setShowAdjustModal(false)} style={{ background: 'transparent', border: 'none', color: '#c9c9d1', fontSize: '1.2rem', cursor: 'pointer' }}>✕</button>
            </div>

            <div style={{ padding: '24px', overflowY: 'auto' }}>
              <form onSubmit={handleCriarAjuste} style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))', gap: '12px' }}>
                  <div>
                    <label style={{ fontSize: '0.8rem', color: '#c9c9d1', fontWeight: '600' }}>Tipo de Ajuste</label>
                    <select
                      value={novoAjuste.tipo}
                      onChange={(e) => setNovoAjuste({ ...novoAjuste, tipo: e.target.value })}
                      className="adm-select"
                      style={{ marginTop: '4px' }}
                    >
                      <option value="depreciacao">Depreciação de Equipamentos / Elevadores</option>
                      <option value="variacao_estoque">Variação de Estoque / CMV</option>
                      <option value="ajuste_tributario">Ajuste Tributário (Simples/ISS)</option>
                      <option value="provisao">Provisão de Encargos / Garantias</option>
                      <option value="correcao">Correção Contábil</option>
                      <option value="outros">Outros Ajustes Contábeis</option>
                    </select>
                  </div>

                  <div>
                    <label style={{ fontSize: '0.8rem', color: '#c9c9d1', fontWeight: '600' }}>Categoria DRE</label>
                    <select
                      value={novoAjuste.categoria_dre}
                      onChange={(e) => {
                        const catId = e.target.value;
                        const grupo = CATEGORIAS_DRE[catId]?.grupo || 'despesa_operacional';
                        const nat = (grupo === 'receita_bruta' || catId === 'RECEITA_FINANCEIRA')
                          ? 'receita'
                          : (grupo === 'custo_direto' ? 'custo' : 'despesa');
                        setNovoAjuste({ ...novoAjuste, categoria_dre: catId, natureza: nat });
                      }}
                      className="adm-select"
                      style={{ marginTop: '4px' }}
                    >
                      {Object.values(CATEGORIAS_DRE).map((cat) => (
                        <option key={cat.id} value={cat.id}>{cat.nome}</option>
                      ))}
                    </select>
                  </div>
                </div>

                <div>
                  <label style={{ fontSize: '0.8rem', color: '#c9c9d1', fontWeight: '600' }}>Descrição</label>
                  <input
                    type="text"
                    placeholder="Ex: Depreciação mensal elevador automotivo"
                    value={novoAjuste.descricao}
                    onChange={(e) => setNovoAjuste({ ...novoAjuste, descricao: e.target.value })}
                    className="adm-input"
                    style={{ width: '100%', padding: '10px 12px', marginTop: '4px' }}
                  />
                </div>

                <div>
                  <label style={{ fontSize: '0.8rem', color: '#c9c9d1', fontWeight: '600' }}>Valor (R$)</label>
                  <input
                    type="number"
                    step="0.01"
                    placeholder="0,00"
                    value={novoAjuste.valor}
                    onChange={(e) => setNovoAjuste({ ...novoAjuste, valor: e.target.value })}
                    className="adm-input"
                    style={{ width: '100%', padding: '10px 12px', marginTop: '4px' }}
                  />
                </div>

                <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px', marginTop: '6px' }}>
                  <button
                    type="button"
                    onClick={() => setShowAdjustModal(false)}
                    className="adm-btn-ghost"
                  >
                    Cancelar
                  </button>
                  <button
                    type="submit"
                    className="adm-primary"
                  >
                    Salvar Ajuste
                  </button>
                </div>
              </form>

              <div className="dre-aj-sec">
                <h5>Ajustes do Período ({ajustes.length})</h5>
                {ajustes.length === 0 ? (
                  <p className="dre-aj-empty">Nenhum ajuste registrado para este mês.</p>
                ) : (
                  <div className="dre-aj-list">
                    {ajustes.map((a) => (
                      <div key={a.id} className="dre-aj-item">
                        <div className="dre-aj-info">
                          <strong>{a.descricao}</strong>
                          <span>
                            {a.tipo} • {CATEGORIAS_DRE[a.categoria_dre]?.nome || a.categoria_dre}
                          </span>
                        </div>
                        <div className="dre-aj-right">
                          <span className="dre-aj-val">{formatCurrency(a.valor)}</span>
                          <button
                            type="button"
                            className="dre-aj-del"
                            onClick={() => handleRemoverAjuste(a.id)}
                            title="Remover este ajuste contábil"
                          >
                            Excluir
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* MODAL: REVISAR CLASSIFICAÇÃO */}
      {showClassifyModal && (
        <div 
          role="dialog"
          aria-modal="true"
          onClick={() => setShowClassifyModal(false)}
          style={{
            position: 'fixed',
            top: 0, left: 0, width: '100vw', height: '100vh',
            backgroundColor: 'rgba(0,0,0,0.72)',
            backdropFilter: 'blur(4px)',
            display: 'flex', alignItems: 'center', justifyContent: 'center',
            zIndex: 99999, padding: '20px'
          }}
        >
          <div 
            onClick={(e) => e.stopPropagation()}
            style={{
              backgroundColor: '#1d1d21',
              borderRadius: '14px',
              maxWidth: '820px',
              width: '100%',
              maxHeight: '90vh',
              display: 'flex',
              flexDirection: 'column',
              boxShadow: '0 25px 50px -12px rgba(0, 0, 0, 0.25)',
              overflow: 'hidden'
            }}
          >
            <div style={{ padding: '20px 24px', borderBottom: '1px solid rgba(255,255,255,0.14)', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <div>
                <h4 style={{ margin: 0, color: '#ffffff', fontSize: '1.1rem', fontWeight: 'bold' }}>
                  Classificação de Lançamentos Pendentes ({dreResult.pendencias?.length || 0})
                </h4>
                <div style={{ fontSize: '0.78rem', color: '#c9c9d1' }}>Revise ou altere a categoria contábil dos lançamentos do caixa</div>
              </div>
              <button onClick={() => setShowClassifyModal(false)} style={{ background: 'transparent', border: 'none', color: '#c9c9d1', fontSize: '1.2rem', cursor: 'pointer' }}>✕</button>
            </div>

            <div style={{ padding: '20px', overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: '10px' }}>
              {(dreResult.pendencias || []).length === 0 ? (
                <div style={{ padding: '24px', textAlign: 'center', color: 'var(--adm-ok)', fontWeight: 600 }}>
                  ✓ Todos os lançamentos deste período já estão categorizados!
                </div>
              ) : (
                (dreResult.pendencias || []).map((p, idx) => {
                  const catSelecionada = pendenciaCats[p.id] ?? (p.categoria_dre !== 'PENDENTE' ? p.categoria_dre : 'DESPESA_ADMINISTRATIVA');
                  return (
                    <div key={p.id || idx} style={{ padding: '12px 16px', background: 'rgba(255,255,255,0.04)', borderRadius: '8px', border: '1px solid rgba(255,255,255,0.14)', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '10px' }}>
                      <div>
                        <div style={{ fontWeight: '700', color: '#ffffff', fontSize: '0.88rem' }}>{p.descricao}</div>
                        <div style={{ fontSize: '0.75rem', color: '#c9c9d1', marginTop: '2px' }}>
                          Origem: {p.origem} • {formatCurrency(p.valor)}{p.socio_nome ? ` • Sócio: ${p.socio_nome}` : ''}
                        </div>
                      </div>
                      <div className="dre-sel">
                        <select
                          value={catSelecionada}
                          onChange={(e) => setPendenciaCats(prev => ({ ...prev, [p.id]: e.target.value }))}
                          style={{ padding: '6px 10px', borderRadius: '6px', border: '1px solid rgba(255,255,255,0.3)', color: '#fff', fontSize: '0.82rem', background: '#111114' }}
                        >
                          {Object.keys(CATEGORIAS_DRE).map(k => (
                            <option key={k} value={k}>{CATEGORIAS_DRE[k].nome}</option>
                          ))}
                        </select>
                        <button
                          type="button"
                          className="adm-primary"
                          style={{ padding: '6px 14px', fontSize: '0.78rem' }}
                          onClick={async () => {
                            const ok = await handleClassificarItem(p, catSelecionada, p.socio_nome || null);
                            if (ok) {
                              setPendenciaCats(prev => {
                                const next = { ...prev };
                                delete next[p.id];
                                return next;
                              });
                            }
                          }}
                        >
                          Salvar
                        </button>
                      </div>
                    </div>
                  );
                })
              )}
            </div>

            <div style={{ padding: '14px 24px', borderTop: '1px solid rgba(255,255,255,0.14)', background: 'rgba(255,255,255,0.04)', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              {(dreResult.pendencias || []).length > 0 ? (
                <button
                  onClick={handleAprovarSugestoes}
                  className="adm-primary"
                >
                  Aprovar Todas as Sugestões
                </button>
              ) : <span />}
              <button
                onClick={() => setShowClassifyModal(false)}
                style={{ padding: '8px 16px', background: 'rgba(255,255,255,0.14)', color: '#c9c9d1', border: 'none', borderRadius: '6px', fontWeight: '600', cursor: 'pointer' }}
              >
                Fechar
              </button>
            </div>
          </div>
        </div>
      )}
      </div>, document.body)}

    </div>
  );
};

// ========================================================
// COMPONENTE: CARD ESTILO PNBOX (ACORDEÃO LIMPO E MODERNO)
// ========================================================
const PNBoxCard = ({
  titulo,
  valor,
  percentual,
  isExpanded,
  onToggle,
  hasTooltip,
  tooltipText,
  emptySubtitle,
  isDestaque,
  destaqueCor,
  children
}) => {
  return (
    <div style={{
      background: '#1d1d21',
      border: isDestaque ? `2px solid ${destaqueCor}` : '1px solid rgba(255,255,255,0.14)',
      borderRadius: '8px',
      overflow: 'hidden',
      boxShadow: '0 1px 2px rgba(255,255,255,0.04)',
      transition: 'border-color 0.2s ease, box-shadow 0.2s ease'
    }}>
      {/* Cabeçalho do Card (Clicável) */}
      <div 
        className="dre-card-h"
        onClick={onToggle}
        style={{
          padding: '18px 24px',
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          cursor: 'pointer',
          userSelect: 'none',
          background: isExpanded ? 'rgba(255,255,255,0.04)' : '#1d1d21'
        }}
      >
        {/* Esquerda: Título com (?) */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
          <span style={{ fontSize: '1.05rem', fontWeight: '700', color: '#ffffff' }}>
            {titulo}
          </span>
          {hasTooltip && (
            <span 
              title={tooltipText}
              style={{
                width: '18px',
                height: '18px',
                borderRadius: '50%',
                border: '1.5px solid #c9c9d1',
                color: '#c9c9d1',
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                fontSize: '0.72rem',
                fontWeight: 'bold',
                cursor: 'help'
              }}
            >
              ?
            </span>
          )}
        </div>

        {/* Direita: Valor, Percentual e Chevron */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '28px' }}>
          <span style={{ fontSize: '1.05rem', fontWeight: '700', color: isDestaque ? destaqueCor : '#ffffff' }}>
            {formatCurrency(valor)}
          </span>
          <span style={{ fontSize: '0.92rem', color: '#c9c9d1', minWidth: '65px', textAlign: 'right' }}>
            {formatPercent(percentual)}
          </span>
          <span style={{ fontSize: '0.9rem', color: '#c9c9d1', transform: isExpanded ? 'rotate(180deg)' : 'rotate(0deg)', transition: 'transform 0.2s ease' }}>
            ▼
          </span>
        </div>
      </div>

      {/* Subtítulo informativo quando recolhido ou quando não há dados */}
      {!isExpanded && (
        <div 
          onClick={onToggle}
          style={{
            padding: '0 24px 16px',
            fontSize: '0.82rem',
            color: '#c9c9d1',
            textAlign: 'center',
            cursor: 'pointer'
          }}
        >
          {emptySubtitle}
          <div style={{ marginTop: '4px', fontSize: '0.75rem', color: '#c9c9d1' }}>
            ▲
          </div>
        </div>
      )}

      {/* Conteúdo Expansível (Sublinhas e Lançamentos) */}
      {isExpanded && children}
    </div>
  );
};

// ========================================================
// COMPONENTE: SUB-LINHA COM DRILLDOWN DE LANÇAMENTOS E RASTREABILIDADE
// ========================================================
const SubLineRow = ({ nome, valor, totalBase, isDeducao, itens, isExpanded, onToggle }) => {
  const perc = totalBase > 0 ? (Math.abs(valor) / totalBase) * 100 : 0;
  const numItens = Array.isArray(itens) ? itens.length : 0;

  return (
    <div style={{ borderBottom: '1px solid rgba(255,255,255,0.14)' }}>
      <div className="dre-sub-row">
        <div className="dre-sub-name">
          <span className="dre-sub-nome">{nome}</span>
          {numItens > 0 && (
            <button
              onClick={onToggle}
              style={{
                background: isExpanded ? 'rgba(255,255,255,0.07)' : 'rgba(255,255,255,0.07)',
                color: isExpanded ? '#c9c9d1' : '#c9c9d1',
                border: '1px solid',
                borderColor: isExpanded ? '#9a9aa6' : '#c9c9d1',
                borderRadius: '6px',
                padding: '3px 10px',
                fontSize: '0.74rem',
                fontWeight: '600',
                cursor: 'pointer',
                display: 'inline-flex',
                alignItems: 'center',
                gap: '5px'
              }}
            >
              {isExpanded ? '▲ Ocultar' : `▼ Ver de onde vem (${numItens} itens)`}
            </button>
          )}
        </div>
        <div className="dre-sub-vals">
          <span className="dre-sub-val" style={{ color: isDeducao ? '#ff5a4d' : '#ffffff' }}>
            {isDeducao && valor > 0 ? '-' : ''}{formatCurrency(valor)}
          </span>
          <span className="dre-sub-pct">
            {formatPercent(perc)}
          </span>
        </div>
      </div>

      {/* Detalhamento dos lançamentos individuais com Origem e Conta Bancária */}
      {isExpanded && numItens > 0 && (
        <div style={{ background: 'rgba(255,255,255,0.04)', padding: '14px 20px', borderTop: '1px dashed #c9c9d1' }}>
          <div style={{ 
            fontSize: '0.74rem', 
            color: '#c9c9d1', 
            marginBottom: '10px', 
            fontWeight: '700',
            textTransform: 'uppercase',
            letterSpacing: '0.04em',
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            flexWrap: 'wrap',
            gap: '6px'
          }}>
            <span>Origem detalhada de cada valor nesta linha:</span>
            <span>Total: {formatCurrency(valor)} ({numItens} lançamentos)</span>
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
            {itens.map((it, iIdx) => (
              <div 
                key={iIdx}
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  padding: '9px 12px',
                  background: '#1d1d21',
                  borderRadius: '6px',
                  fontSize: '0.8rem',
                  border: '1px solid rgba(255,255,255,0.14)',
                  boxShadow: '0 1px 2px rgba(255,255,255,0.04)',
                  flexWrap: 'wrap',
                  gap: '8px'
                }}
              >
                <div style={{ display: 'flex', flexDirection: 'column', gap: '4px', flex: '1 1 300px' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                    <strong style={{ color: '#ffffff', fontSize: '0.85rem' }}>{it.descricao}</strong>
                    {it.socio_nome && (
                      <span style={{
                        background: 'rgba(255,255,255,0.07)',
                        color: '#c9c9d1',
                        padding: '1px 7px',
                        borderRadius: '4px',
                        fontSize: '0.72rem',
                        fontWeight: '700'
                      }}>
                        Sócio: {it.socio_nome}
                      </span>
                    )}
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '0.73rem', color: '#c9c9d1', flexWrap: 'wrap' }}>
                    <span>{it.data ? it.data.split('-').reverse().join('/') : 'Data n/d'}</span>
                    <span>•</span>
                    <span style={{ fontWeight: '500' }}>{it.origem}</span>
                    {it.conta && (
                      <>
                        <span>•</span>
                        <span style={{
                          background: it.conta.includes('KAIRÓS') ? 'rgba(255,255,255,0.07)' : (it.conta.includes('ROMANOS') ? 'rgba(255,255,255,0.07)' : 'rgba(255,255,255,0.07)'),
                          color: it.conta.includes('KAIRÓS') ? '#c9c9d1' : (it.conta.includes('ROMANOS') ? '#c9c9d1' : '#c9c9d1'),
                          padding: '1px 7px',
                          borderRadius: '4px',
                          fontWeight: '700',
                          border: '1px solid rgba(255,255,255,0.04)'
                        }}>
                          {it.tipo_origem === 'os' ? 'Entrou em' : 'Saiu de'}: {it.conta}
                        </span>
                      </>
                    )}
                    {it.cliente && (
                      <>
                        <span>•</span>
                        <span>{it.cliente} {it.placa ? `(${it.placa})` : ''}</span>
                      </>
                    )}
                    {it.mecanico && (
                      <>
                        <span>•</span>
                        <span>Mecânico: {it.mecanico}</span>
                      </>
                    )}
                  </div>
                </div>
                <div style={{ textAlign: 'right' }}>
                  <span style={{ 
                    fontWeight: '700', 
                    fontSize: '0.88rem', 
                    color: isDeducao ? '#ff5a4d' : '#ffffff' 
                  }}>
                    {isDeducao && it.valor > 0 ? '-' : ''}{formatCurrency(it.valor)}
                  </span>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};

export default DREManager;
