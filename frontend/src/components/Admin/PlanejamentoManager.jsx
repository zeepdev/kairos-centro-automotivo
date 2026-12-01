import React, { useState, useEffect, useMemo, useCallback } from 'react';
import './metas.css';
import { supabase } from '../../lib/supabase';
import { calcularDRE } from '../../lib/dreCalculator';
import { 
  calcularAtingimentoMetas, 
  calcularCenariosProjecao, 
  simularFaturamentoLucro, 
  calcularOrcadoVsRealizado 
} from '../../lib/planejamentoCalculator';
import { fetchFinanceiroMetas, saveFinanceiroMetas } from '../../lib/dreStorage';

const formatCurrency = (val) => {
  return (parseFloat(val) || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
};

export const PlanejamentoManager = () => {
  // Período
  const [selectedMonth, setSelectedMonth] = useState(() => {
    const now = new Date();
    return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
  });

  const [activeSubTab, setActiveSubTab] = useState('cockpit'); // 'cockpit' | 'metas' | 'orcamento' | 'cenarios' | 'simulador'
  const [considerarSabado, setConsiderarSabado] = useState(true);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [saveSuccess, setSaveSuccess] = useState(false);

  // Dados do banco
  const [orcamentos, setOrcamentos] = useState([]);
  const [fluxoCaixa, setFluxoCaixa] = useState([]);
  const [gastosFixos, setGastosFixos] = useState([]);
  const [mecanicos, setMecanicos] = useState([]);
  const [classificacoes, setClassificacoes] = useState([]);

  // Configuração de Metas e Orçamento do Mês
  const [metasConfig, setMetasConfig] = useState({
    meta_faturamento: 45000,
    meta_lucro_liquido: 10000,
    dias_uteis_mes: 25,
    ticket_medio_alvo: 650,
    metas_atividades: {},
    metas_mecanicos: {},
    orcamento_categorias: {
      '1': 45000, // Receita Bruta
      '4': 13000, // Custos Diretos
      '6': 18000  // Despesas Operacionais
    }
  });

  // Estado do Simulador
  const [simLucroAlvo, setSimLucroAlvo] = useState(15000);

  // 1. Carregar dados
  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [
        { data: orcData },
        { data: fcData },
        { data: gfData },
        { data: mecData },
        { data: classData },
        metasData
      ] = await Promise.all([
        supabase.from('orcamentos').select('*'),
        supabase.from('fluxo_caixa').select('*'),
        supabase.from('gastos_fixos').select('*'),
        supabase.from('mecanicos').select('*').order('nome'),
        supabase.from('dre_classificacoes').select('*'),
        fetchFinanceiroMetas(selectedMonth)
      ]);

      setOrcamentos(orcData || []);
      setFluxoCaixa(fcData || []);
      setGastosFixos(gfData || []);
      setMecanicos(mecData || []);
      setClassificacoes(classData || []);

      if (metasData) {
        setMetasConfig(prev => ({
          ...prev,
          ...metasData,
          metas_atividades: metasData.metas_atividades || {},
          metas_mecanicos: metasData.metas_mecanicos || {},
          orcamento_categorias: metasData.orcamento_categorias || prev.orcamento_categorias
        }));
      }
    } catch (err) {
      console.warn('Erro ao carregar dados de planejamento:', err);
    } finally {
      setLoading(false);
    }
  }, [selectedMonth]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  // 2. Apurar DRE do mês para alimentar metas
  const dreData = useMemo(() => {
    return calcularDRE({
      orcamentos,
      fluxoCaixa,
      gastosFixos,
      classificacoes,
      ajustes: [],
      mesAno: selectedMonth
    });
  }, [orcamentos, fluxoCaixa, gastosFixos, classificacoes, selectedMonth]);

  // 3. Cálculos de Atingimento
  const atingimento = useMemo(() => {
    return calcularAtingimentoMetas({
      metasConfig,
      dreData,
      orcamentos,
      mecanicos,
      mesAno: selectedMonth,
      considerarSabado
    });
  }, [metasConfig, dreData, orcamentos, mecanicos, selectedMonth, considerarSabado]);

  // 4. Cálculos do Cockpit / Visão Geral Financeira
  const contasPagarMes = useMemo(() => {
    return (gastosFixos || []).filter(g => {
      const match = !selectedMonth || (g.data_vencimento && g.data_vencimento.startsWith(selectedMonth)) || (g.mes_competencia && g.mes_competencia.startsWith(selectedMonth));
      return match && g.status === 'em_aberto';
    });
  }, [gastosFixos, selectedMonth]);

  const totalContasPagar = useMemo(() => {
    return contasPagarMes.reduce((acc, g) => acc + (parseFloat(g.valor) || 0), 0);
  }, [contasPagarMes]);

  const contasReceber = useMemo(() => {
    return (orcamentos || []).filter(o => {
      const status = (o.status || '').toLowerCase();
      const isValido = status.includes('finalizado') || status.includes('conclu') || status.includes('aprovado');
      return isValido && !o.pago;
    });
  }, [orcamentos]);

  const totalContasReceber = useMemo(() => {
    return contasReceber.reduce((acc, o) => {
      const total = parseFloat(o.valor_total || o.total) || 0;
      const jaPago = parseFloat(o.valor_pago || o.pago_parcial) || 0;
      return acc + Math.max(0, total - jaPago);
    }, 0);
  }, [contasReceber]);

  const caixaMes = useMemo(() => {
    let entradas = 0;
    let saidas = 0;
    (fluxoCaixa || []).forEach(fc => {
      if (fc.data && fc.data.startsWith(selectedMonth)) {
        (fc.entradas || []).forEach(e => { entradas += parseFloat(e.valor) || 0; });
        (fc.saidas || []).forEach(s => { saidas += parseFloat(s.valor) || 0; });
      }
    });
    return {
      entradas,
      saidas,
      saldo: entradas - saidas
    };
  }, [fluxoCaixa, selectedMonth]);

  const alertasFinanceiros = useMemo(() => {
    const list = [];
    const hoje = new Date().toISOString().split('T')[0];
    const vencidos = contasPagarMes.filter(g => g.data_vencimento && g.data_vencimento < hoje);
    if (vencidos.length > 0) {
      list.push({ tipo: 'erro', texto: `🚨 ${vencidos.length} conta(s) a pagar com vencimento atrasado no mês!` });
    }
    if (contasPagarMes.length > 0) {
      list.push({ tipo: 'aviso', texto: `📌 ${contasPagarMes.length} conta(s) a pagar em aberto (${formatCurrency(totalContasPagar)})` });
    }
    if (contasReceber.length > 0) {
      list.push({ tipo: 'info', texto: `💳 ${contasReceber.length} O.S. finalizada(s) aguardando recebimento (${formatCurrency(totalContasReceber)})` });
    }
    if (atingimento.receitaRealizada < atingimento.pontoEquilibrio) {
      list.push({ tipo: 'atencao', texto: `⚖️ Faltam ${formatCurrency(atingimento.pontoEquilibrio - atingimento.receitaRealizada)} para o Ponto de Equilíbrio (Break-Even).` });
    } else {
      list.push({ tipo: 'sucesso', texto: `🎉 Ponto de Equilíbrio batido! Lucro operacional estimado em ${formatCurrency(atingimento.lucroRealizado)}.` });
    }
    return list;
  }, [contasPagarMes, totalContasPagar, contasReceber, totalContasReceber, atingimento]);

  // 5. Projeções de Cenários
  const cenarios = useMemo(() => {
    return calcularCenariosProjecao({
      receitaRealizada: atingimento.receitaRealizada,
      diasDecorridos: atingimento.diasDecorridos,
      diasRestantes: atingimento.diasRestantes,
      margemContribuicaoPercent: atingimento.margemContribuicaoPercent,
      despesasFixas: atingimento.despesasFixas
    });
  }, [atingimento]);

  // 6. Simulação de Lucro Desejado
  const simulacao = useMemo(() => {
    return simularFaturamentoLucro({
      despesasFixas: atingimento.despesasFixas,
      margemContribuicaoPercent: atingimento.margemContribuicaoPercent,
      lucroAlvo: simLucroAlvo,
      ticketMedio: atingimento.ticketMedioReal,
      receitaAtual: atingimento.receitaRealizada
    });
  }, [atingimento, simLucroAlvo]);

  // 7. Matriz Orçado vs Realizado
  const matrizOrcamento = useMemo(() => {
    return calcularOrcadoVsRealizado({
      orcamentoCategorias: metasConfig.orcamento_categorias || {},
      dreData
    });
  }, [metasConfig.orcamento_categorias, dreData]);

  // Salvar Metas e Orçamento no Supabase
  const handleSave = async () => {
    setSaving(true);
    setSaveSuccess(false);
    try {
      await saveFinanceiroMetas(selectedMonth, metasConfig);
      setSaveSuccess(true);
      setTimeout(() => setSaveSuccess(false), 3500);
    } catch (e) {
      alert('Erro ao salvar metas: ' + (e.message || e));
    } finally {
      setSaving(false);
    }
  };

  const handleMetasConfigChange = (field, value) => {
    setMetasConfig(prev => ({
      ...prev,
      [field]: value
    }));
  };

  const handleAtividadeMetaChange = (id, val) => {
    setMetasConfig(prev => ({
      ...prev,
      metas_atividades: {
        ...prev.metas_atividades,
        [id]: parseFloat(val) || 0
      }
    }));
  };

  const handleMecanicoMetaChange = (nome, val) => {
    setMetasConfig(prev => ({
      ...prev,
      metas_mecanicos: {
        ...prev.metas_mecanicos,
        [nome]: parseFloat(val) || 0
      }
    }));
  };

  const handleOrcamentoCategoriaChange = (linhaId, val) => {
    setMetasConfig(prev => ({
      ...prev,
      orcamento_categorias: {
        ...prev.orcamento_categorias,
        [linhaId]: parseFloat(val) || 0
      }
    }));
  };

  return (
    <div className="metas">
      {/* Header com Controles e Período */}
      <div className="adm-agenda-head">
        <h2 className="metas-title">🎯 Planejamento Financeiro, Metas & Orçamento</h2>
        <p className="metas-sub">Kairós Centro Automotivo • Projeções, Break-Even e Simulações Gerenciais</p>
      </div>

      <div className="metas-bar">
        {/* Seletor Mês */}
        <div className="metas-field">
          <span>Mês/Ano:</span>
          <input
            type="month"
            className="metas-month"
            value={selectedMonth}
            onChange={(e) => setSelectedMonth(e.target.value)}
          />
        </div>

        {/* Toggle Sábado Útil */}
        <label className="metas-field">
          <input
            type="checkbox"
            checked={considerarSabado}
            onChange={(e) => setConsiderarSabado(e.target.checked)}
          />
          Sábado Útil (Oficina)
        </label>

        {/* Botão Salvar */}
        <button
          type="button"
          className={`adm-primary${saveSuccess ? ' ok-state' : ''}`}
          onClick={handleSave}
          disabled={saving}
        >
          {saving ? '⏳ Salvando...' : saveSuccess ? '✅ Metas Salvas!' : '💾 Salvar Metas & Orçamento'}
        </button>
      </div>

      {/* Faixa de Calendário Operacional do Mês */}
      <div className="metas-strip">
        <div className="metas-strip-l">
          <span>
            🗓️ Calendário do Mês: <strong>{atingimento.diasUteisTotal} dias úteis</strong>
          </span>
          <span>
            ⏱️ Decorridos: <strong className="info">{atingimento.diasDecorridos} dias</strong>
          </span>
          <span>
            ⏳ Restantes: <strong className="warn">{atingimento.diasRestantes} dias úteis</strong>
          </span>
        </div>
        <div>
          <span>
            Média Diária Realizada: <strong className="ok">{formatCurrency(atingimento.mediaDiariaRealizada)}/dia</strong>
          </span>
        </div>
      </div>

      {/* Cards Executivos de Metas no Topo */}
      <div className="metas-kpis">
        {/* Card 1: Meta de Faturamento */}
        <div className="adm-card metas-kpi">
          <div className="metas-kpi-h">
            <span className="metas-kpi-l">Meta de Faturamento</span>
            <span className={`metas-badge${atingimento.percFaturamento >= 100 ? ' ok' : ''}`}>
              {atingimento.percFaturamento.toFixed(1)}%
            </span>
          </div>
          <div className="metas-kpi-v">{formatCurrency(atingimento.receitaRealizada)}</div>
          <div className="metas-kpi-s">Alvo: {formatCurrency(atingimento.metaFaturamento)}</div>
          <div className="metas-track">
            <div className={`metas-fill${atingimento.percFaturamento >= 100 ? ' ok' : ''}`} style={{ width: `${Math.min(100, atingimento.percFaturamento)}%` }} />
          </div>
          <div className={`metas-kpi-r ${atingimento.restanteFaturamento === 0 ? 'ok' : 'warn'}`}>
            {atingimento.restanteFaturamento === 0 ? '🎉 Meta Atingida!' : `Faltam ${formatCurrency(atingimento.restanteFaturamento)}`}
          </div>
        </div>

        {/* Card 2: Meta Diária Restante */}
        <div className="adm-card metas-kpi">
          <div className="metas-kpi-h">
            <span className="metas-kpi-l">Meta Diária Restante</span>
          </div>
          <div className="metas-kpi-v warn">{formatCurrency(atingimento.metaDiariaRestante)}</div>
          <div className="metas-kpi-s flush">Por dia útil restante ({atingimento.diasRestantes} dias)</div>
          <div className="metas-kpi-f">
            Ritmo Atual: <strong>{formatCurrency(atingimento.mediaDiariaRealizada)}/dia</strong>
          </div>
        </div>

        {/* Card 3: Veículos / OS Necessárias */}
        <div className="adm-card metas-kpi">
          <div className="metas-kpi-h">
            <span className="metas-kpi-l">O.S. / Carros Alvo</span>
          </div>
          <div className="metas-kpi-v info">{atingimento.osRestantesEstimadas} veículos</div>
          <div className="metas-kpi-s flush">Necessários p/ bater a meta</div>
          <div className="metas-kpi-f">
            Ticket Médio: <strong>{formatCurrency(atingimento.ticketMedioReal)}</strong> ({atingimento.totalOS} O.S. pagas)
          </div>
        </div>

        {/* Card 4: Meta de Lucro Líquido */}
        <div className="adm-card metas-kpi">
          <div className="metas-kpi-h">
            <span className="metas-kpi-l">Meta de Lucro</span>
            <span className={`metas-badge ${atingimento.percLucro >= 100 ? 'ok' : 'warn'}`}>
              {atingimento.percLucro.toFixed(1)}%
            </span>
          </div>
          <div className={`metas-kpi-v ${atingimento.lucroRealizado >= 0 ? 'ok' : 'bad'}`}>{formatCurrency(atingimento.lucroRealizado)}</div>
          <div className="metas-kpi-s">Meta: {formatCurrency(atingimento.metaLucro)}</div>
          <div className="metas-track">
            <div className="metas-fill ok" style={{ width: `${Math.min(100, Math.max(0, atingimento.percLucro))}%` }} />
          </div>
          <div className="metas-kpi-r">
            Margem Líquida: <strong>{dreData?.indicadores?.margemLiquidaPercent ? dreData.indicadores.margemLiquidaPercent.toFixed(1) : 0}%</strong>
          </div>
        </div>

        {/* Card 5: Ponto de Equilíbrio (Break-Even) */}
        <div className="adm-card metas-kpi">
          <div className="metas-kpi-h">
            <span className="metas-kpi-l">Ponto de Equilíbrio</span>
          </div>
          <div className="metas-kpi-v purple">{formatCurrency(atingimento.pontoEquilibrio)}</div>
          <div className="metas-kpi-s flush">Despesas Fixas: {formatCurrency(atingimento.despesasFixas)}</div>
          <div className={`metas-kpi-f b ${atingimento.receitaRealizada >= atingimento.pontoEquilibrio ? 'ok' : 'warn'}`}>
            {atingimento.receitaRealizada >= atingimento.pontoEquilibrio
              ? `✅ Ponto de Equilíbrio Batido (+${formatCurrency(atingimento.receitaRealizada - atingimento.pontoEquilibrio)})`
              : `⚠️ Faltam ${formatCurrency(atingimento.pontoEquilibrio - atingimento.receitaRealizada)} p/ cobrir custos fixos`}
          </div>
        </div>
      </div>

      {/* Navegação por Sub-Abas */}
      <div className="metas-tabs" role="tablist">
        {[
          { id: 'cockpit', label: '🧭 Visão Geral & Cockpit' },
          { id: 'metas', label: '🎯 Metas do Mês & Equipe' },
          { id: 'orcamento', label: '📊 Orçado vs Realizado (DRE)' },
          { id: 'cenarios', label: '🔮 Projeção de Cenários' },
          { id: 'simulador', label: '🧮 Simulador de Metas & Lucro' }
        ].map(tab => (
          <button
            key={tab.id}
            type="button"
            role="tab"
            aria-selected={activeSubTab === tab.id}
            className={`adm-chip${activeSubTab === tab.id ? ' on' : ''}`}
            onClick={() => setActiveSubTab(tab.id)}
          >
            {tab.label}
          </button>
        ))}
      </div>

      <div className="metas-body">
      {/* Conteúdo da Aba 0: Cockpit & Visão Geral Financeira */}
      {activeSubTab === 'cockpit' && (
        <div>
          {/* Alertas Financeiros */}
          {alertasFinanceiros.length > 0 && (
            <div className="metas-alerts">
              {alertasFinanceiros.map((alt, aIdx) => (
                <div key={aIdx} className={`metas-alert ${alt.tipo}`}>
                  {alt.texto}
                </div>
              ))}
            </div>
          )}

          {/* Grids da Visão Geral */}
          <div className="metas-grid">
            {/* Bloco 1: Caixa do Mês (Financeiro) */}
            <div className="adm-card metas-box">
              <div className="metas-box-h">
                <h4 className="info">💵 Fluxo de Caixa ({selectedMonth})</h4>
                <small>Financeiro / Realizado</small>
              </div>
              <div className="metas-line">
                <span>Entradas de Caixa:</span>
                <strong className="ok">{formatCurrency(caixaMes.entradas)}</strong>
              </div>
              <div className="metas-line">
                <span>Saídas de Caixa:</span>
                <strong className="bad">{formatCurrency(caixaMes.saidas)}</strong>
              </div>
              <div className="metas-total">
                <span>Resultado Financeiro:</span>
                <strong className={caixaMes.saldo >= 0 ? 'ok' : 'bad'}>
                  {formatCurrency(caixaMes.saldo)}
                </strong>
              </div>
            </div>

            {/* Bloco 2: Contas a Pagar e a Receber */}
            <div className="adm-card metas-box">
              <div className="metas-box-h">
                <h4 className="warn">📑 Contas a Pagar & Receber</h4>
                <small>Pendências Ativas</small>
              </div>
              <div className="metas-line">
                <span>A Receber ({contasReceber.length} clientes):</span>
                <strong className="info">{formatCurrency(totalContasReceber)}</strong>
              </div>
              <div className="metas-line">
                <span>A Pagar ({contasPagarMes.length} despesas):</span>
                <strong className="bad">{formatCurrency(totalContasPagar)}</strong>
              </div>
              <div className="metas-total">
                <span>Saldo Previsto Futuro:</span>
                <strong className={(totalContasReceber - totalContasPagar) >= 0 ? 'info' : 'bad'}>
                  {formatCurrency(totalContasReceber - totalContasPagar)}
                </strong>
              </div>
            </div>

            {/* Bloco 3: DRE por Competência */}
            <div className="adm-card metas-box">
              <div className="metas-box-h">
                <h4 className="purple">📊 DRE Gerencial ({selectedMonth})</h4>
                <small>Regime de Competência</small>
              </div>
              <div className="metas-line">
                <span>Receita Líquida:</span>
                <strong className="metas-strong">{formatCurrency(atingimento.receitaRealizada)}</strong>
              </div>
              <div className="metas-line">
                <span>Margem Contribuição:</span>
                <strong className="ok">{formatCurrency(atingimento.margemContribuicao)} ({atingimento.margemContribuicaoPercent.toFixed(1)}%)</strong>
              </div>
              <div className="metas-total">
                <span>Lucro Líquido DRE:</span>
                <strong className={atingimento.lucroRealizado >= 0 ? 'ok' : 'bad'}>
                  {formatCurrency(atingimento.lucroRealizado)}
                </strong>
              </div>
            </div>
          </div>

          {/* Destaque Conciliação DRE x Caixa */}
          <div className="adm-card metas-recon">
            <div>
              <strong className="t">⚖️ Conciliação Competência (DRE) vs Financeiro (Caixa)</strong>
              <p>
                Diferença temporária entre lucro apurado pelos serviços executados ({formatCurrency(atingimento.lucroRealizado)}) e dinheiro que entrou no caixa ({formatCurrency(caixaMes.saldo)}): <strong className="warn">{formatCurrency(atingimento.lucroRealizado - caixaMes.saldo)}</strong>
              </p>
            </div>
            <button type="button" className="adm-primary" onClick={() => setActiveSubTab('metas')}>
              Definir Metas & Orçamento →
            </button>
          </div>
        </div>
      )}

      {/* Conteúdo da Aba 1: Metas do Mês, Especialidades & Mecânicos */}
      {activeSubTab === 'metas' && (
        <div>
          {/* Configuração Geral das Metas */}
          <div className="adm-card">
            <h3 className="metas-h3">⚙️ Parâmetros Globais de Metas ({selectedMonth})</h3>
            <div className="metas-grid g200">
              <div>
                <label className="metas-lbl">Meta de Faturamento (R$)</label>
                <input
                  type="number"
                  className="metas-in"
                  value={metasConfig.meta_faturamento}
                  onChange={(e) => handleMetasConfigChange('meta_faturamento', parseFloat(e.target.value) || 0)}
                />
              </div>
              <div>
                <label className="metas-lbl">Meta de Lucro Líquido (R$)</label>
                <input
                  type="number"
                  className="metas-in"
                  value={metasConfig.meta_lucro_liquido}
                  onChange={(e) => handleMetasConfigChange('meta_lucro_liquido', parseFloat(e.target.value) || 0)}
                />
              </div>
              <div>
                <label className="metas-lbl">Dias Úteis Estimados</label>
                <input
                  type="number"
                  className="metas-in"
                  value={metasConfig.dias_uteis_mes}
                  onChange={(e) => handleMetasConfigChange('dias_uteis_mes', parseInt(e.target.value, 10) || 22)}
                />
              </div>
              <div>
                <label className="metas-lbl">Ticket Médio Alvo (R$)</label>
                <input
                  type="number"
                  className="metas-in"
                  value={metasConfig.ticket_medio_alvo}
                  onChange={(e) => handleMetasConfigChange('ticket_medio_alvo', parseFloat(e.target.value) || 0)}
                />
              </div>
            </div>
          </div>

          {/* Metas por Especialidade Automotiva */}
          <div className="adm-card">
            <h3 className="metas-h3">🛠️ Metas por Especialidade Automotiva</h3>
            <div className="metas-grid g15">
              {atingimento.atividades.map(atv => (
                <div key={atv.id} className="metas-item">
                  <div className="metas-item-h">
                    <div className="metas-item-n">
                      <span>{atv.icone}</span>
                      <span>{atv.nome}</span>
                    </div>
                    <span className={`metas-pct ${atv.percentual >= 100 ? 'ok' : 'info'}`}>
                      {atv.percentual.toFixed(1)}%
                    </span>
                  </div>

                  <div className="metas-item-row">
                    <div>
                      <small>Meta (R$):</small>
                      <input
                        type="number"
                        className="metas-in sm"
                        placeholder="0.00"
                        value={metasConfig.metas_atividades[atv.id] || ''}
                        onChange={(e) => handleAtividadeMetaChange(atv.id, e.target.value)}
                      />
                    </div>
                    <div>
                      <small>Realizado:</small>
                      <div className="metas-item-val ok">{formatCurrency(atv.realizado)}</div>
                    </div>
                  </div>

                  <div className="metas-track sm">
                    <div className={`metas-fill ${atv.percentual >= 100 ? 'ok' : 'info'}`} style={{ width: `${Math.min(100, atv.percentual)}%` }} />
                  </div>
                  <div className="metas-item-f">
                    <span>Peso na oficina: {atv.participacaoNaReceita.toFixed(1)}%</span>
                    <span>{atv.restante > 0 ? `Faltam ${formatCurrency(atv.restante)}` : 'Concluído'}</span>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Metas por Mecânico */}
          <div className="adm-card">
            <h3 className="metas-h3">👨‍🔧 Metas de Produção por Mecânico</h3>
            {atingimento.mecanicos.length === 0 ? (
              <p className="metas-empty">Nenhum mecânico ativo cadastrado no sistema.</p>
            ) : (
              <div className="metas-grid g15">
                {atingimento.mecanicos.map(mec => (
                  <div key={mec.id} className="metas-item">
                    <div className="metas-item-h">
                      <strong className="metas-item-n">🔧 {mec.nome}</strong>
                      <span className={`metas-pct ${mec.percentual >= 100 ? 'ok' : 'warn'}`}>
                        {mec.percentual.toFixed(1)}%
                      </span>
                    </div>

                    <div className="metas-item-row">
                      <div>
                        <small>Meta (R$):</small>
                        <input
                          type="number"
                          className="metas-in sm"
                          placeholder="0.00"
                          value={metasConfig.metas_mecanicos[mec.nome] || ''}
                          onChange={(e) => handleMecanicoMetaChange(mec.nome, e.target.value)}
                        />
                      </div>
                      <div>
                        <small>Produção ({mec.osQtd} O.S.):</small>
                        <div className="metas-item-val info">{formatCurrency(mec.realizado)}</div>
                      </div>
                    </div>

                    <div className="metas-track sm">
                      <div className={`metas-fill ${mec.percentual >= 100 ? 'ok' : 'warn'}`} style={{ width: `${Math.min(100, mec.percentual)}%` }} />
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Conteúdo da Aba 2: Orçado vs Realizado (DRE Orçamentária) */}
      {activeSubTab === 'orcamento' && (
        <div className="adm-card">
          <div className="adm-card-head">
            <div>
              <h3 className="adm-card-title">📊 DRE Orçamentária: Orçado vs Realizado</h3>
              <p className="adm-card-desc">
                Defina o teto orçamentário por linha contábil e acompanhe os desvios em tempo real.
              </p>
            </div>
            <div className="metas-legend">
              <span className="ok">● No Alvo</span>
              <span className="warn">● Atenção (+10%)</span>
              <span className="bad">● Estourado</span>
            </div>
          </div>

          <div className="metas-tw">
            <table className="metas-table">
              <thead>
                <tr>
                  <th>Linha Contábil DRE</th>
                  <th className="th-in">Orçado (R$)</th>
                  <th>Realizado DRE (R$)</th>
                  <th>Desvio (R$)</th>
                  <th>Desvio (%)</th>
                  <th className="c">Situação</th>
                </tr>
              </thead>
              <tbody>
                {matrizOrcamento.map(linha => {
                  const isPos = linha.desvio >= 0;
                  const isReceita = linha.id === '1' || linha.id === '3';
                  let statusTone = '';
                  let statusLabel = 'Indefinido';

                  if (linha.status === 'atingido' || linha.status === 'dentro') {
                    statusTone = 'ok';
                    statusLabel = isReceita ? '✅ Atingido' : '✅ Sob Controle';
                  } else if (linha.status === 'atencao') {
                    statusTone = 'warn';
                    statusLabel = '⚠️ Atenção';
                  } else if (linha.status === 'abaixo' || linha.status === 'estourado') {
                    statusTone = 'bad';
                    statusLabel = isReceita ? '🚨 Abaixo da Meta' : '🚨 Estourado';
                  }
                  const desvioTone = isPos ? (isReceita ? 'ok' : 'bad') : (isReceita ? 'bad' : 'ok');
                  const rowCls = linha.tipo.includes('header') ? 'hd' : (linha.tipo.includes('total') ? 'tt' : '');

                  return (
                    <React.Fragment key={linha.id}>
                      <tr className={rowCls}>
                        <td>{linha.titulo}</td>
                        <td>
                          <input
                            type="number"
                            className="metas-in sm"
                            placeholder="0.00"
                            value={metasConfig.orcamento_categorias[linha.id] || ''}
                            onChange={(e) => handleOrcamentoCategoriaChange(linha.id, e.target.value)}
                          />
                        </td>
                        <td className="metas-strong">{formatCurrency(linha.realizado)}</td>
                        <td className={desvioTone}>
                          {isPos ? '+' : ''}{formatCurrency(linha.desvio)}
                        </td>
                        <td className="metas-muted">
                          {linha.orcado > 0 ? `${linha.desvioPercent > 0 ? '+' : ''}${linha.desvioPercent.toFixed(1)}%` : '-'}
                        </td>
                        <td className="c">
                          <span className={`metas-st ${statusTone}`}>{statusLabel}</span>
                        </td>
                      </tr>

                      {/* Sublinhas */}
                      {linha.sublinhas && linha.sublinhas.map((sub, sIdx) => (
                        <tr key={sIdx} className="sub">
                          <td>• {sub.nome}</td>
                          <td>-</td>
                          <td className="v">{formatCurrency(sub.realizado)}</td>
                          <td>-</td>
                          <td>-</td>
                          <td className="c">-</td>
                        </tr>
                      ))}
                    </React.Fragment>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Conteúdo da Aba 3: Projeção de Cenários (Conservador, Base, Otimista) */}
      {activeSubTab === 'cenarios' && (
        <div>
          <div className="adm-card">
            <div className="metas-h3-wrap">
              <h3 className="metas-h3 flush">🔮 Projeções Inteligentes de Fechamento do Mês</h3>
              <p>
                Baseado no ritmo diário atual ({formatCurrency(cenarios.ritmoDiario)}/dia) e nos {atingimento.diasRestantes} dias úteis restantes.
              </p>
            </div>
          </div>

          <div className="metas-grid g300">
            {[cenarios.conservador, cenarios.base, cenarios.otimista].map((cen, cIdx) => (
              <div key={cIdx} className="adm-card metas-cen" style={{ borderColor: cen.cor }}>
                <div className="metas-cen-h">
                  <h4 style={{ color: cen.cor }}>{cen.nome}</h4>
                  <span className="metas-badge neutral">
                    {cen.atingiuPontoEquilibrio ? '✅ Cobre Custos Fixos' : '⚠️ Abaixo do Break-Even'}
                  </span>
                </div>
                <p className="metas-cen-d">{cen.descricao}</p>

                <div className="metas-cen-sec">
                  <small>Receita Faturada Projetada:</small>
                  <div className="metas-cen-v">{formatCurrency(cen.receitaProjetada)}</div>
                  <div className={`metas-cen-n ${cen.receitaProjetada >= atingimento.metaFaturamento ? 'ok' : 'warn'}`}>
                    {cen.receitaProjetada >= atingimento.metaFaturamento
                      ? `Bate a meta (+${formatCurrency(cen.receitaProjetada - atingimento.metaFaturamento)})`
                      : `Faltarão ${formatCurrency(atingimento.metaFaturamento - cen.receitaProjetada)}`}
                  </div>
                </div>

                <div className="metas-cen-two">
                  <div>
                    <small>Lucro Líquido Est.:</small>
                    <div className={cen.lucroProjetado >= 0 ? 'ok' : 'bad'}>
                      {formatCurrency(cen.lucroProjetado)}
                    </div>
                  </div>
                  <div>
                    <small>Margem Líquida Est.:</small>
                    <div className="info">
                      {cen.margemLiquidaProjetada.toFixed(1)}%
                    </div>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Conteúdo da Aba 4: Simulador de Metas & Lucro Desejado */}
      {activeSubTab === 'simulador' && (
        <div className="adm-card metas-sim-pad">
          <div className="metas-h3-wrap">
            <h3 className="metas-h3 flush">🧮 Simulador: Quanto a oficina precisa vender para bater seus objetivos?</h3>
            <p>
              Utiliza a metodologia contábil de Margem de Contribuição ({atingimento.margemContribuicaoPercent.toFixed(1)}%) e Despesas Estruturais ({formatCurrency(atingimento.despesasFixas)}) para responder exatamente quanto faturar e quantos carros atender.
            </p>
          </div>

          {/* Seletor do Lucro Alvo */}
          <div className="metas-sim-ask">
            <label>
              Quanto de Lucro Líquido você quer que sobre para a Kairós no mês?
            </label>
            <div className="metas-sim-in">
              <input
                type="number"
                className="metas-in metas-sim-big"
                value={simLucroAlvo}
                onChange={(e) => setSimLucroAlvo(parseFloat(e.target.value) || 0)}
              />
              <div className="metas-sim-quick">
                {[8000, 10000, 15000, 20000, 30000].map(val => (
                  <button
                    key={val}
                    type="button"
                    className={`metas-chip${simLucroAlvo === val ? ' on' : ''}`}
                    onClick={() => setSimLucroAlvo(val)}
                  >
                    {formatCurrency(val)}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Resultados da Simulação */}
          <div className="metas-grid g240">
            <div className="metas-res">
              <small>Faturamento Total Exigido:</small>
              <strong className="info">{formatCurrency(simulacao.faturamentoNecessario)}</strong>
              <p>Fórmula: (Despesas Fixas + Lucro) ÷ % Margem Contribuição</p>
            </div>

            <div className="metas-res">
              <small>Faturamento Adicional Necessário:</small>
              <strong className="warn">{formatCurrency(simulacao.adicionalNecessario)}</strong>
              <p>Além do que já foi faturado até hoje ({formatCurrency(atingimento.receitaRealizada)})</p>
            </div>

            <div className="metas-res">
              <small>Veículos / O.S. Extras Necessárias:</small>
              <strong className="ok">{simulacao.veiculosNecessarios} veículos</strong>
              <p>Considerando ticket médio de {formatCurrency(atingimento.ticketMedioReal)}</p>
            </div>

            <div className="metas-res">
              <small>Ritmo Restante Necessário:</small>
              <strong className="purple">
                {atingimento.diasRestantes > 0 ? formatCurrency(simulacao.adicionalNecessario / atingimento.diasRestantes) : formatCurrency(0)}/dia
              </strong>
              <p>Durante os {atingimento.diasRestantes} dias úteis restantes</p>
            </div>
          </div>
        </div>
      )}
      </div>
    </div>
  );
};

export default PlanejamentoManager;
