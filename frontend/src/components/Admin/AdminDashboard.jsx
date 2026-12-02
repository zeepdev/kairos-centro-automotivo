import { apiFetch } from '../../lib/apiFetch';
import React, { useEffect, useRef, useState } from 'react';
import Turnstile from '../common/Turnstile';
import { Link, useSearchParams } from 'react-router-dom';
import PDFGenerator from './PDFGenerator';
import UpdatePhotoModal from './UpdatePhotoModal';
import ViewVehicleModal from './ViewVehicleModal';
import InvoiceModal from './InvoiceModal';
import QuickRegisterModal from './QuickRegisterModal';
import DirectBudgetModal from './DirectBudgetModal';
import ConfirmPaymentModal from './ConfirmPaymentModal';
import EditBudgetModal from './EditBudgetModal';
import MecanicosManager from './MecanicosManager';
import FluxoCaixa from './FluxoCaixa';
import GastosFixos from './GastosFixos';
import DREManager from './DREManager';
import PlanejamentoManager from './PlanejamentoManager';
import ErrorBoundary from '../ErrorBoundary';
import { supabase } from '../../lib/supabase';
import { calcularPrioridade, PRIORIDADES } from '../../lib/prioridade';
import { parseAvaliacaoSite, parseProgresso, mergeProgressoAvaliacaoSite } from '../../lib/avaliacaoSite';
import { registrarLog, fetchLogs } from '../../services/logService';
import './admin-shell.css';

const ADM_TABS = [
  { id: 'atendimentos', label: 'Orçamentos', sub: 'Pedidos recebidos, valores e andamento' },
  { id: 'agenda', label: 'Agenda', sub: 'Serviços marcados para cada dia' },
  { id: 'fluxo_caixa', label: 'Caixa', sub: 'Fechamento do dia, consolidado e extrato' },
  { id: 'gastos_fixos', label: 'Gastos', sub: 'Despesas fixas e recorrentes' },
  { id: 'dre', label: 'DRE', sub: 'Resultado do período, receitas e despesas' },
  { id: 'planejamento', label: 'Metas', sub: 'Metas e planejamento do mês' },
  { id: 'mecanicos', label: 'Mecânicos', sub: 'Equipe e comissões' },
  { id: 'depoimentos', label: 'Depoimentos', sub: 'Avaliações para aprovar ou remover' },
  { id: 'logs', label: 'Logs', sub: 'Histórico de ações no sistema' },
];

const AdmSvg = ({ children, size = 16 }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{children}</svg>
);
const ADM_ICONS = {
  whatsapp: <AdmSvg size={13}><path d="M21 11.5a8.5 8.5 0 0 1-12.6 7.4L3 20.5l1.7-5.2A8.5 8.5 0 1 1 21 11.5z" /></AdmSvg>,
  car: <AdmSvg size={13}><path d="M5 16V11l2-5h10l2 5v5M3 16h18M7.5 19v-3M16.5 19v-3" /><circle cx="8" cy="13" r=".6" /><circle cx="16" cy="13" r=".6" /></AdmSvg>,
  history: <AdmSvg size={13}><path d="M3 12a9 9 0 1 0 3-6.7L3 8M3 3v5h5M12 7v5l3 2" /></AdmSvg>,
  clock: <AdmSvg size={12}><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 2" /></AdmSvg>,
  edit: <AdmSvg size={16}><path d="M4 20h4L19 9l-4-4L4 16v4zM13.5 6.5l4 4" /></AdmSvg>,
  camera: <AdmSvg size={16}><path d="M4 8h3l2-3h6l2 3h3v11H4z" /><circle cx="12" cy="13" r="3.5" /></AdmSvg>,
  pdf: <AdmSvg size={16}><path d="M6 3h8l5 5v13H6zM14 3v5h5M9 13h6M9 17h6" /></AdmSvg>,
  invoice: <AdmSvg size={16}><path d="M6 3h12v18l-3-2-3 2-3-2-3 2zM9 8h6M9 12h6" /></AdmSvg>,
  trash: <AdmSvg size={16}><path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3" /></AdmSvg>,
  calendar: <AdmSvg size={26}><rect x="4" y="5" width="16" height="15" rx="2" /><path d="M4 10h16M9 3v4M15 3v4" /></AdmSvg>,
  upload: <AdmSvg size={15}><path d="M12 16V4M7 9l5-5 5 5M4 20h16" /></AdmSvg>,
};
const admBRL = (v) => (parseFloat(v) || 0).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });


const LogsSistemaView = () => {
  const [logs, setLogs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [filterModulo, setFilterModulo] = useState('TODOS');

  const loadLogs = async () => {
    setLoading(true);
    const data = await fetchLogs(200);
    setLogs(data);
    setLoading(false);
  };

  useEffect(() => {
    loadLogs();

    const channel = supabase
      .channel('logs_sistema_realtime_channel')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'logs_sistema' }, () => {
        loadLogs();
      })
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, []);

  const filtered = logs.filter(l => {
    const matchSearch = l.detalhes?.toLowerCase().includes(search.toLowerCase()) || l.usuario?.toLowerCase().includes(search.toLowerCase());
    const matchModulo = filterModulo === 'TODOS' || l.modulo === filterModulo;
    return matchSearch && matchModulo;
  });

  const getActionBadge = (acao) => {
    switch (acao) {
      case 'EXCLUSAO': return { bg: '#ef444422', color: '#ef4444', label: '🗑️ EXCLUSÃO' };
      case 'PAGAMENTO': return { bg: '#10b98122', color: '#10b981', label: '💵 PAGAMENTO' };
      case 'CRIACAO': return { bg: '#3b82f622', color: '#3b82f6', label: '✨ CRIAÇÃO' };
      case 'STATUS_ALTERADO': return { bg: '#f59e0b22', color: '#f59e0b', label: '🔄 STATUS' };
      case 'EDICAO': return { bg: '#8b5cf622', color: '#8b5cf6', label: '✏️ EDIÇÃO' };
      case 'FECHAMENTO_CAIXA': return { bg: '#10b98122', color: '#10b981', label: '📊 FECHAMENTO' };
      default: return { bg: '#333', color: '#aaa', label: acao };
    }
  };

  return (
    <div className="adm-card">
      <div className="adm-card-head">
        <div>
          <h3 className="adm-card-title">📜 Histórico e Logs de Sistema</h3>
          <p className="adm-card-desc">
            Registro de auditoria: acompanhe todas as exclusões, pagamentos, baixas e alterações feitas.
          </p>
        </div>
        <button onClick={loadLogs} className="adm-btn-ghost">
          🔄 Atualizar Logs
        </button>
      </div>

      {/* Filtros */}
      <div className="adm-search-row adm-logs-filters">
        <input
          type="text"
          className="adm-input"
          placeholder="Pesquisar por detalhes, ID ou usuário..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
        <select
          className="adm-select adm-logs-select"
          value={filterModulo}
          onChange={(e) => setFilterModulo(e.target.value)}
        >
          <option value="TODOS">Todos os Módulos</option>
          <option value="Orçamentos">Orçamentos</option>
          <option value="Orçamentos / Fluxo de Caixa">Pagamentos / Baixas</option>
          <option value="Fluxo de Caixa">Fluxo de Caixa</option>
          <option value="Mecânicos">Mecânicos</option>
        </select>
      </div>

      {/* Tabela de Logs */}
      {loading ? (
        <p className="adm-empty">Carregando histórico de auditoria...</p>
      ) : filtered.length === 0 ? (
        <p className="adm-empty">Nenhum log encontrado para os filtros selecionados.</p>
      ) : (
        <div className="adm-logs-list">
          {filtered.map(log => {
            const badge = getActionBadge(log.acao);
            const dateStr = log.created_at ? new Date(log.created_at).toLocaleString('pt-BR') : '';

            return (
              <div key={log.id} className="adm-log-row">
                <div className="adm-log-main">
                  <span className="adm-log-badge" style={{ background: badge.bg, color: badge.color }}>
                    {badge.label}
                  </span>
                  <div>
                    <div className="adm-log-det">{log.detalhes}</div>
                    <div className="adm-log-meta">
                      Módulo: <span>{log.modulo}</span> • Usuário: <span>{log.usuario}</span>
                    </div>
                  </div>
                </div>
                <div className="adm-log-date">
                  🕒 {dateStr}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};

const AdminDashboard = ({ initialTab = 'atendimentos', initialSubTab = 'diario' }) => {
  const [searchParams] = useSearchParams();
  const urlTab = searchParams.get('tab');
  const urlSubTab = searchParams.get('subtab') || initialSubTab;

  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [checkingSession, setCheckingSession] = useState(true);
  const [emailInput, setEmailInput] = useState('');
  const [passwordInput, setPasswordInput] = useState('');
  const [captchaToken, setCaptchaToken] = useState(null);
  const tsRef = useRef(null);
  const [loginError, setLoginError] = useState('');
  const [loginLoading, setLoginLoading] = useState(false);

  const [atendimentos, setAtendimentos] = useState([]);
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);

  // Avisos da TV
  const [avisos, setAvisos] = useState([]);
  const [uploadingAviso, setUploadingAviso] = useState(false);

  const [historyFilter, setHistoryFilter] = useState(null);
  const [priorityFilter, setPriorityFilter] = useState(null);
  const [selectedClientForPDF, setSelectedClientForPDF] = useState(null);
  const [selectedForUpdate, setSelectedForUpdate] = useState(null);
  const [selectedPlacaForView, setSelectedPlacaForView] = useState(null);
  const [selectedForInvoice, setSelectedForInvoice] = useState(null);
  const [selectedForPayment, setSelectedForPayment] = useState(null);
  const [selectedForEdit, setSelectedForEdit] = useState(null);
  const [showDirectBudget, setShowDirectBudget] = useState(false);
  const [depoimentos, setDepoimentos] = useState([]);
  const [activeTab, setActiveTab] = useState(urlTab || initialTab); // 'atendimentos', 'agenda', 'fluxo_caixa', 'gastos_fixos', 'mecanicos', 'depoimentos', 'logs'
  const [admMenu, setAdmMenu] = useState(false);
  const admMenuRef = useRef(null);
  const admTabsRef = useRef(null);
  const admTabsScrolledFor = useRef(null);
  const progressQueueRef = useRef({});
  useEffect(() => {
    // roda a cada render até o header existir; rola a linha de abas só quando a aba ativa muda
    const nav = admTabsRef.current;
    if (!nav || admTabsScrolledFor.current === activeTab) return;
    const el = nav.querySelector('.adm-tab.on');
    if (!el) return;
    admTabsScrolledFor.current = activeTab;
    const n = nav.getBoundingClientRect(), t = el.getBoundingClientRect();
    nav.scrollLeft += (t.left - n.left) - (n.width - t.width) / 2;
  });
  useEffect(() => {
    if (!admMenu) return;
    const onDown = (e) => { if (admMenuRef.current && !admMenuRef.current.contains(e.target)) setAdmMenu(false); };
    const onKey = (e) => { if (e.key === 'Escape') setAdmMenu(false); };
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    return () => { document.removeEventListener('mousedown', onDown); document.removeEventListener('keydown', onKey); };
  }, [admMenu]);
  const [showQuickRegister, setShowQuickRegister] = useState(false);

  useEffect(() => {
    if (urlTab) setActiveTab(urlTab);
    else if (initialTab && initialTab !== 'atendimentos') setActiveTab(initialTab);
  }, [urlTab, initialTab]);

  // Ao montar, verifica se já existe sessão Supabase válida e se o usuário é admin.
  useEffect(() => {
    (async () => {
      const { data: { user } } = await supabase.auth.getUser();
      if (user) {
        const { data: cliente } = await supabase
          .from('clientes')
          .select('is_admin')
          .eq('id', user.id)
          .single();
        if (cliente?.is_admin) setIsAuthenticated(true);
      }
      setCheckingSession(false);
    })();
  }, []);

  const handleLogin = async (e) => {
    e.preventDefault();
    setLoginLoading(true);
    setLoginError('');

    try {
      const { data, error } = await supabase.auth.signInWithPassword({
        email: emailInput,
        password: passwordInput,
        options: { captchaToken }
      });
      if (error) throw new Error('E-mail ou senha incorretos.');

      const { data: cliente, error: clienteError } = await supabase
        .from('clientes')
        .select('is_admin')
        .eq('id', data.user.id)
        .single();

      if (clienteError || !cliente?.is_admin) {
        await supabase.auth.signOut();
        throw new Error('Você não tem permissão para acessar o painel.');
      }

      setIsAuthenticated(true);
    } catch (err) {
      setLoginError(err.message);
      setPasswordInput('');
    } finally {
      setLoginLoading(false);
      setCaptchaToken(null);
      tsRef.current?.reset();
    }
  };

  const handleLogout = async () => {
    await supabase.auth.signOut();
    setIsAuthenticated(false);
    setEmailInput('');
    setPasswordInput('');
  };

  const fetchAtendimentos = async () => {
    try {
      const { data, error } = await supabase
        .from('orcamentos')
        .select('*')
        .order('id', { ascending: false });

      if (error) throw error;

      if (data) {
        const formatados = data.map(item => ({
          ...item,
          dataHora: item.created_at,
          status: item.status || 'Pendente',
          prioridade: calcularPrioridade(item.servicoDesejado, item.descricao),
          valor_total: item.valor_total || 0
        }));
        setAtendimentos(formatados);
      }
    } catch (error) {
      console.error('Erro ao carregar dados do Supabase', error);
    } finally {
      setLoading(false);
    }
  };

  const fetchAvisos = async () => {
    try {
      const { data, error } = await supabase.from('avisos').select('*').order('created_at', { ascending: false });
      if (!error && data) setAvisos(data);
    } catch (err) {
      console.error('Erro ao carregar avisos', err);
    }
  };

  const fetchDepoimentos = async () => {
    try {
      const { data, error } = await supabase
        .from('depoimentos')
        .select('*')
        .order('created_at', { ascending: false });
      if (!error && data) setDepoimentos(data);
    } catch (err) {
      console.error('Erro ao carregar depoimentos', err);
    }
  };

  useEffect(() => {
    if (isAuthenticated) {
      fetchAtendimentos();
      fetchAvisos();
      fetchDepoimentos();

      const channel = supabase
        .channel('admin_dashboard_realtime_channel')
        .on('postgres_changes', { event: '*', schema: 'public', table: 'orcamentos' }, () => {
          fetchAtendimentos();
        })
        .on('postgres_changes', { event: '*', schema: 'public', table: 'depoimentos' }, () => {
          fetchDepoimentos();
        })
        .on('postgres_changes', { event: '*', schema: 'public', table: 'avisos' }, () => {
          fetchAvisos();
        })
        .subscribe();

      return () => {
        supabase.removeChannel(channel);
      };
    }
  }, [isAuthenticated]);

  const handleUpdateValor = async (id, valor) => {
    const raw = valor === null || valor === undefined ? '' : String(valor).trim();
    const numericVal = parseFloat(raw);
    if (!raw || Number.isNaN(numericVal) || numericVal < 0) return;

    const currentItem = atendimentos.find(a => a.id === id);
    if (currentItem && Number(currentItem.valor_total || 0) === numericVal) return;

    try {
      const { error } = await supabase
        .from('orcamentos')
        .update({ valor_total: numericVal })
        .eq('id', id);
      if (error) throw error;
      fetchAtendimentos();
    } catch (err) {
      console.error('Erro ao atualizar valor:', err);
      alert('⚠️ Não foi possível atualizar o valor do orçamento.');
    }
  };

  const handleModeracaoDepoimento = async (id, aprovado) => {
    try {
      const { error } = await supabase
        .from('depoimentos')
        .update({ aprovado })
        .eq('id', id);
      if (error) throw error;
      fetchDepoimentos();
    } catch (err) {
      console.error('Erro na moderação:', err);
    }
  };

  const handleDeleteDepoimento = async (id) => {
    if (!confirm('Excluir este depoimento permanentemente?')) return;
    try {
      const { error } = await supabase.from('depoimentos').delete().eq('id', id);
      if (error) throw error;
      fetchDepoimentos();
    } catch (err) {
      console.error('Erro ao excluir depoimento:', err);
    }
  };

  const [aiLoading, setAiLoading] = useState({});

  const handleAIFix = async (id, text) => {
    setAiLoading(prev => ({ ...prev, [id]: true }));
    try {
      const baseUrl = import.meta.env.VITE_API_URL || '';
      const res = await apiFetch(`${baseUrl}/api/ai/fix-text`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text })
      });
      const data = await res.json();
      
      if (!data.success) throw new Error(data.error);

      // Salva no banco de dados a versão corrigida
      const { error } = await supabase
        .from('depoimentos')
        .update({ comentario: data.correctedText })
        .eq('id', id);

      if (error) throw error;
      fetchDepoimentos();
    } catch (err) {
      console.error('Erro ao usar IA:', err);
      alert('Erro ao corrigir texto com IA: ' + err.message);
    } finally {
      setAiLoading(prev => ({ ...prev, [id]: false }));
    }
  };

  const handleStatusChange = async (id, newStatus) => {
    try {
      const itemToUpdate = atendimentos.find(a => a.id === id);
      const { error } = await supabase
        .from('orcamentos')
        .update({ status: newStatus })
        .eq('id', id);

      if (error) throw error;

      registrarLog({
        acao: 'STATUS_ALTERADO',
        modulo: 'Orçamentos',
        detalhes: `Status do Orçamento #${id} (${itemToUpdate?.nome || 'Cliente'}) alterado de "${itemToUpdate?.status || 'Pendente'}" para "${newStatus}".`,
        metadata: { id, oldStatus: itemToUpdate?.status, newStatus }
      });

      fetchAtendimentos();
    } catch (error) {
      console.error('Erro ao atualizar status', error);
      // Fallback update in UI if the status column doesn't exist in Supabase yet
      setAtendimentos(prev => prev.map(item => item.id === id ? { ...item, status: newStatus } : item));
    }
  };

  const handleProgressChange = (id, patch) => {
    const itemSnapshot = atendimentos.find(a => a.id === id);
    const prevSnapshot = parseProgresso(itemSnapshot?.status, itemSnapshot?.avaliacaoSite);
    if (
      !progressQueueRef.current[id] &&
      (patch.passo === undefined || (Number(patch.passo) || 0) === prevSnapshot.passo) &&
      (patch.ponto === undefined || (patch.ponto ?? '') === (prevSnapshot.ponto || ''))
    ) {
      return Promise.resolve();
    }

    const prevTask = progressQueueRef.current[id] || Promise.resolve();
    const runTask = prevTask.catch(() => {}).then(async () => {
      try {
        const { data: freshRow, error: fetchErr } = await supabase
          .from('orcamentos')
          .select('status, avaliacaoSite')
          .eq('id', id)
          .maybeSingle();

        if (fetchErr) {
          console.warn('Erro ao ler avaliacaoSite antes de salvar progresso:', fetchErr);
        }

        const baseRaw = freshRow && 'avaliacaoSite' in freshRow ? freshRow.avaliacaoSite : itemSnapshot?.avaliacaoSite;
        const baseStatus = freshRow?.status ?? itemSnapshot?.status;
        const currProg = parseProgresso(baseStatus, baseRaw);

        const nextPasso = patch.passo !== undefined ? (Number(patch.passo) || 0) : currProg.passo;
        const nextPonto = patch.ponto !== undefined ? (patch.ponto ?? '') : (currProg.ponto || '');

        if (currProg.passo === nextPasso && (currProg.ponto || '') === nextPonto) {
          return;
        }

        const packedValue = mergeProgressoAvaliacaoSite(baseRaw, nextPasso, nextPonto);
        const { error } = await supabase
          .from('orcamentos')
          .update({ avaliacaoSite: packedValue })
          .eq('id', id);

        if (error) throw error;

        setAtendimentos(prev => prev.map(a => (a.id === id ? { ...a, avaliacaoSite: packedValue } : a)));
        fetchAtendimentos();
      } catch (error) {
        console.error('Erro ao atualizar progresso', error);
        alert('Erro ao atualizar progresso.');
      }
    });

    const queuedTask = runTask.finally(() => {
      if (progressQueueRef.current[id] === queuedTask) {
        delete progressQueueRef.current[id];
      }
    });
    progressQueueRef.current[id] = queuedTask;

    return queuedTask;
  };

  const handleDeleteAtendimento = async (id) => {
    const itemToDelete = atendimentos.find(a => a.id === id);
    if (!window.confirm(`Tem certeza que deseja apagar o orçamento #${id} (${itemToDelete?.nome || 'Cliente'}) permanentemente?`)) return;
    try {
      const { error } = await supabase.from('orcamentos').delete().eq('id', id);
      if (error) throw error;

      registrarLog({
        acao: 'EXCLUSAO',
        modulo: 'Orçamentos',
        detalhes: `Orçamento #${id} de ${itemToDelete?.nome || 'Cliente'} (Placa: ${itemToDelete?.placa || 'Sem placa'}, Valor: R$ ${itemToDelete?.valor_total || 0}) foi excluído permanentemente.`,
        metadata: { id, nome: itemToDelete?.nome, placa: itemToDelete?.placa, valor: itemToDelete?.valor_total }
      });

      fetchAtendimentos();
    } catch (error) {
      console.error('Erro ao deletar', error);
      alert('Erro ao apagar orçamento.');
    }
  };

  const handleUploadAviso = async (e) => {
    const file = e.target.files[0];
    if (!file) return;

    setUploadingAviso(true);
    try {
      const fileName = `${Date.now()}_${file.name}`;
      
      // Upload para o Storage
      const { error: uploadError } = await supabase.storage
        .from('avisos')
        .upload(fileName, file, { cacheControl: '3600', upsert: false });

      if (uploadError) throw uploadError;

      // Pegar URL pública
      const { data: publicUrlData } = supabase.storage.from('avisos').getPublicUrl(fileName);

      // Salvar na tabela
      const { error: dbError } = await supabase.from('avisos').insert([{
        url: publicUrlData.publicUrl,
        nome_arquivo: fileName
      }]);

      if (dbError) throw dbError;

      fetchAvisos();
    } catch (err) {
      console.error('Erro no upload do aviso:', err);
      alert('Erro ao fazer upload da imagem: ' + err.message);
    } finally {
      setUploadingAviso(false);
      e.target.value = ''; // reseta o input
    }
  };

  const handleDeleteAviso = async (aviso) => {
    if (!window.confirm('Deseja excluir este aviso da TV?')) return;
    try {
      // Deletar do Storage
      await supabase.storage.from('avisos').remove([aviso.nome_arquivo]);
      // Deletar da Tabela
      await supabase.from('avisos').delete().eq('id', aviso.id);
      
      fetchAvisos();
    } catch (err) {
      console.error('Erro ao deletar aviso:', err);
    }
  };

  if (checkingSession) {
    return (
      <div className="dash-page adm-loading">
        <p>Verificando sessão...</p>
      </div>
    );
  }

  if (!isAuthenticated) {
    return (
      <div className="dash-page adm-loading">
        <form onSubmit={handleLogin} className="adm-login-card">
          <h2 className="adm-login-title">Acesso Restrito</h2>
          <p className="adm-login-sub">Área exclusiva da Gestão Kairós</p>

          <div className="adm-login-field">
            <label>E-mail</label>
            <input
              type="email"
              value={emailInput}
              onChange={(e) => setEmailInput(e.target.value)}
              required
              autoComplete="username"
            />
          </div>

          <div className="adm-login-field">
            <label>Senha</label>
            <input
              type="password"
              placeholder="Digite sua senha"
              value={passwordInput}
              onChange={(e) => setPasswordInput(e.target.value)}
              required
              autoComplete="current-password"
            />
          </div>

          <Turnstile ref={tsRef} onToken={setCaptchaToken} theme="dark" />

          {loginError && <p className="adm-login-error">⚠️ {loginError}</p>}

          <button type="submit" className="adm-login-btn" disabled={loginLoading || !captchaToken}>
            {loginLoading ? 'Entrando...' : 'Entrar no Painel'}
          </button>

          <div className="adm-login-back">
            <Link to="/">Voltar ao Site</Link>
          </div>
        </form>
      </div>
    );
  }

  // Estatísticas
  const totalAtendimentos = atendimentos.length;
  const pendentes = atendimentos.filter(a => a.status === 'Pendente').length;
  const finalizados = atendimentos.filter(a => a.status === 'Finalizado').length;

  let filteredData = atendimentos;

  if (historyFilter) {
    filteredData = atendimentos.filter(a => a.placa === historyFilter);
  } else {
    filteredData = atendimentos.filter(a =>
      a.nome?.toLowerCase().includes(search.toLowerCase()) ||
      a.whatsapp?.includes(search) ||
      a.placa?.toLowerCase().includes(search.toLowerCase()) ||
      a.servicoDesejado?.toLowerCase().includes(search.toLowerCase())
    );
  }

  if (priorityFilter) {
    filteredData = filteredData.filter(a => a.prioridade.label === priorityFilter);
  }

  // Ordenação: prioridade (desc) > id (desc). Urgentes sempre no topo.
  filteredData = [...filteredData].sort((a, b) => {
    if (b.prioridade.nivel !== a.prioridade.nivel) return b.prioridade.nivel - a.prioridade.nivel;
    return b.id - a.id;
  });

  // Contadores por prioridade (sobre todos os atendimentos, não só os filtrados)
  const countByPriority = Object.values(PRIORIDADES).reduce((acc, p) => {
    acc[p.label] = atendimentos.filter(a => a.prioridade.label === p.label).length;
    return acc;
  }, {});

  return (
    <div className="dash-page adm adm-root">
      <header className="adm-top">
        <Link to="/" className="adm-brand"><img src="/logo_kairos_transparent.png" alt="Kairós" /><span>Painel</span></Link>
        <nav className="adm-tabs" ref={admTabsRef}>
          {ADM_TABS.map(t => (
            <button key={t.id} onClick={() => setActiveTab(t.id)} className={'adm-tab' + (activeTab === t.id ? ' on' : '')}>{t.label}</button>
          ))}
        </nav>
        <div className="adm-actions" ref={admMenuRef}>
          <button className="adm-primary" onClick={() => setShowDirectBudget(true)}>+ Novo orçamento</button>
          <button className="adm-avatar" aria-label="Menu do usuário" onClick={() => setAdmMenu(v => !v)}>K</button>
          {admMenu && (
            <div className="adm-menu">
              <button onClick={() => { setAdmMenu(false); setShowQuickRegister(true); }}>Cadastrar cliente</button>
              <Link to="/" onClick={() => setAdmMenu(false)}>Voltar ao site</Link>
              <button onClick={handleLogout}>Sair</button>
            </div>
          )}
        </div>
      </header>
      <div className="adm-main">
        <h1 className="adm-title">{ADM_TABS.find(t => t.id === activeTab)?.label}</h1>
        <p className="adm-sub">{ADM_TABS.find(t => t.id === activeTab)?.sub}</p>
        {(activeTab === 'atendimentos' || activeTab === 'agenda') && (
          <div className="adm-stats">
            <div className="adm-stat"><small>REGISTROS</small><strong>{totalAtendimentos}</strong><span>orçamentos e agendamentos</span></div>
            <div className="adm-stat"><small>PENDENTES</small><strong>{pendentes}</strong><span>aguardando retorno</span></div>
            <div className="adm-stat"><small>FATURAMENTO PREVISTO</small><strong className="ok">R$ {atendimentos.reduce((acc, item) => acc + (item.valor_total || 0), 0).toLocaleString('pt-BR', { minimumFractionDigits: 2 })}</strong><span>soma dos valores</span></div>
            <div className="adm-stat"><small>DEPOIMENTOS</small><strong>{depoimentos.filter(d => !d.aprovado).length}</strong><span>para aprovar</span></div>
          </div>
        )}

        {activeTab === 'atendimentos' && (
          <>
{/* Gerenciador da TV */}
            <div className="adm-card">
              <div className="adm-card-head">
                <div>
                  <h3 className="adm-card-title">Avisos da TV (Digital Signage)</h3>
                  <p className="adm-card-desc">
                    Imagens em 1920x1080 (HD) que aparecem na tela da recepção. <Link to="/tv" target="_blank" className="adm-link-red">Abrir TV</Link>
                  </p>
                </div>
                <div>
                  <input
                    type="file"
                    accept="image/png, image/jpeg, image/jpg"
                    id="upload-aviso"
                    hidden
                    onChange={handleUploadAviso}
                    disabled={uploadingAviso}
                  />
                  <label htmlFor="upload-aviso" className="adm-btn-ghost">
                    {ADM_ICONS.upload}
                    {uploadingAviso ? 'Enviando...' : 'Enviar nova imagem'}
                  </label>
                </div>
              </div>

              <div className="adm-tv-list">
                {avisos.length === 0 ? (
                  <p className="adm-card-desc">Nenhuma imagem cadastrada para a TV.</p>
                ) : (
                  avisos.map(aviso => (
                    <div key={aviso.id} className="adm-tv-item">
                      <img src={aviso.url} alt="Aviso" />
                      <button onClick={() => handleDeleteAviso(aviso)} className="adm-tv-del">
                        Excluir
                      </button>
                    </div>
                  ))
                )}
              </div>
            </div>

            <div className="adm-card">
              <div className="adm-search-row">
                <input
                  type="text"
                  className="adm-input"
                  placeholder="Pesquisar por nome, WhatsApp, placa ou serviço..."
                  value={search}
                  onChange={(e) => { setSearch(e.target.value); setHistoryFilter(null); }}
                />
                {historyFilter && (
                  <button onClick={() => setHistoryFilter(null)} className="adm-btn-ghost">
                    Limpar filtro
                  </button>
                )}
              </div>
              {historyFilter && <p className="adm-card-desc adm-hist-note">Exibindo histórico de manutenções da placa: <strong>{historyFilter}</strong></p>}

              {/* Filtros de prioridade */}
              <div className="adm-chips">
                <span className="adm-chips-label">Prioridade</span>
                <button
                  onClick={() => setPriorityFilter(null)}
                  className={`adm-chip${priorityFilter === null ? ' on' : ''}`}
                >
                  Todos ({atendimentos.length})
                </button>
                {Object.values(PRIORIDADES).sort((a, b) => b.nivel - a.nivel).map(p => (
                  <button
                    key={p.label}
                    onClick={() => setPriorityFilter(priorityFilter === p.label ? null : p.label)}
                    className={`adm-chip${priorityFilter === p.label ? ' on' : ''}`}
                  >
                    <i className="adm-dot" data-p={p.nivel} />
                    {p.label} ({countByPriority[p.label] || 0})
                  </button>
                ))}
              </div>
            </div>

          </>
        )}

        {activeTab === 'agenda' && (() => {
          // data local (Brasília), não UTC — toISOString() virava o dia às 21h
          const _n = new Date();
          const hojeStr = `${_n.getFullYear()}-${String(_n.getMonth() + 1).padStart(2, '0')}-${String(_n.getDate()).padStart(2, '0')}`;
          const isDataISO = (v) => /^\d{4}-\d{2}-\d{2}/.test(v || '');
          const listaHoje = atendimentos
            .filter(a => isDataISO(a.dataAgendamento) && a.dataAgendamento.startsWith(hojeStr))
            .sort((x, y) => x.dataAgendamento.localeCompare(y.dataAgendamento));
          // futuros por data; pedidos "Fora de Horário: ..." (sem data) vão no fim
          const proxTodos = atendimentos
            .filter(a => a.dataAgendamento && (isDataISO(a.dataAgendamento) ? a.dataAgendamento > hojeStr + 'T23:59' : true))
            .sort((x, y) => {
              const ix = isDataISO(x.dataAgendamento), iy = isDataISO(y.dataAgendamento);
              if (ix !== iy) return ix ? -1 : 1;
              return ix ? x.dataAgendamento.localeCompare(y.dataAgendamento) : y.id - x.id;
            });
          const listaProx = proxTodos.slice(0, 5);
          const proxResto = proxTodos.length - listaProx.length;
          const dataExtenso = new Date().toLocaleDateString('pt-BR', { weekday: 'long', day: 'numeric', month: 'long' }).toUpperCase();
          const vazio = (txt) => (
            <div className="adm-empty">{ADM_ICONS.calendar}<span>{txt}</span></div>
          );
          return (
            <div className="adm-agenda">
              <div className="adm-agenda-head">
                <small className="adm-kicker">{dataExtenso}</small>
                <h3 className="adm-agenda-title">Agenda do dia</h3>
              </div>
              <div className="adm-agenda-grid">
                <div className="adm-card">
                  <h4 className="adm-card-title adm-card-title-line">Hoje · {listaHoje.length}</h4>
                  {listaHoje.length === 0 ? vazio('Nenhum agendamento para hoje') : listaHoje.map(a => (
                    <div key={a.id} className="adm-ag-row">
                      <span className="adm-ag-time">{a.dataAgendamento.split('T')[1]}</span>
                      <div className="adm-ag-main">
                        <div className="adm-ag-name">{a.nome}</div>
                        <div className="adm-ag-sub">{[a.servicoDesejado, a.placa].filter(Boolean).join(' • ')}</div>
                      </div>
                      {a.status && <span className="adm-ag-status"><i className="adm-dot" />{a.status}</span>}
                    </div>
                  ))}
                </div>
                <div className="adm-card">
                  <h4 className="adm-card-title adm-card-title-line">Próximos · {proxTodos.length}</h4>
                  {listaProx.length === 0 ? vazio('Nenhum agendamento futuro') : listaProx.map(a => (
                    <div key={a.id} className="adm-ag-row">
                      {isDataISO(a.dataAgendamento) ? (
                        <span className="adm-ag-time">
                          {a.dataAgendamento.slice(0, 10).split('-').reverse().join('/')}
                          <small>{a.dataAgendamento.split('T')[1]}</small>
                        </span>
                      ) : (
                        <span className="adm-ag-time" title={a.dataAgendamento}>
                          Fora de horário
                          <small>{String(a.dataAgendamento).replace(/^Fora de Hor[áa]rio:\s*/i, '')}</small>
                        </span>
                      )}
                      <div className="adm-ag-main">
                        <div className="adm-ag-name">{a.nome}</div>
                        <div className="adm-ag-sub">{[a.servicoDesejado, a.placa].filter(Boolean).join(' • ')}</div>
                      </div>
                      {a.status && <span className="adm-ag-status"><i className="adm-dot" />{a.status}</span>}
                    </div>
                  ))}
                  {proxResto > 0 && <div className="adm-ag-more">+{proxResto} {proxResto === 1 ? 'outro agendado' : 'outros agendados'}</div>}
                </div>
              </div>
            </div>
          );
        })()}

        {activeTab === 'depoimentos' && (
          <div className="adm-card">
            <h3 className="adm-card-title adm-card-title-line">⭐ Moderação de Depoimentos</h3>
            {depoimentos.length === 0 ? (
              <p className="adm-card-desc">Nenhum depoimento recebido ainda.</p>
            ) : (
              <div className="adm-dep-grid">
                {depoimentos.map(d => (
                  <div key={d.id} className={`adm-dep${d.aprovado ? ' ok' : ''}`}>
                    <div className="adm-dep-top">
                      <span className="adm-dep-stars">{'★'.repeat(d.estrelas)}</span>
                      <span className="adm-dep-date">{new Date(d.created_at).toLocaleDateString('pt-BR')}</span>
                    </div>
                    <p className="adm-dep-text">"{d.comentario}"</p>
                    <p className="adm-dep-name">{d.nome}</p>
                    <div className="adm-dep-acts">
                      <button
                        onClick={() => handleModeracaoDepoimento(d.id, !d.aprovado)}
                        className={`adm-dep-btn ${d.aprovado ? 'adm-dep-hide' : 'adm-dep-approve'}`}
                      >
                        {d.aprovado ? 'Ocultar' : 'Aprovar'}
                      </button>

                      {!d.aprovado && (
                        <button
                          onClick={() => handleAIFix(d.id, d.comentario)}
                          disabled={aiLoading[d.id]}
                          className="adm-dep-btn adm-dep-ai"
                        >
                          {aiLoading[d.id] ? '✨ Corrigindo...' : '✨ Corrigir com IA'}
                        </button>
                      )}

                      <button
                        onClick={() => handleDeleteDepoimento(d.id)}
                        className="adm-dep-del"
                        title="Excluir"
                      >
                        🗑️
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {activeTab === 'fluxo_caixa' && (
          <ErrorBoundary moduleName="Fluxo de Caixa">
            <FluxoCaixa initialSubTab={urlSubTab} />
          </ErrorBoundary>
        )}
        {activeTab === 'gastos_fixos' && (
          <ErrorBoundary moduleName="Gastos Fixos">
            <GastosFixos />
          </ErrorBoundary>
        )}
        {activeTab === 'dre' && (
          <ErrorBoundary moduleName="DRE">
            <DREManager />
          </ErrorBoundary>
        )}
        {activeTab === 'planejamento' && (
          <ErrorBoundary moduleName="Metas & Planejamento">
            <PlanejamentoManager />
          </ErrorBoundary>
        )}
        {activeTab === 'mecanicos' && (
          <ErrorBoundary moduleName="Mecânicos">
            <MecanicosManager />
          </ErrorBoundary>
        )}
        {activeTab === 'logs' && <LogsSistemaView />}

{(activeTab === 'atendimentos' || activeTab === 'agenda') && (
          <div className="adm-tablewrap">
            {loading ? (
              <p className="adm-empty">Carregando dados...</p>
            ) : (
            <table className="adm-table">
              <thead>
                <tr>
                  <th>Prioridade</th>
                  <th>Cliente / Veículo</th>
                  <th>Serviço / Mecânico</th>
                  <th>Valor</th>
                  <th>Pagamento</th>
                  <th>Status</th>
                  <th>Ações</th>
                </tr>
              </thead>
              <tbody>
                {filteredData.length === 0 ? (
                  <tr><td colSpan="7" className="adm-empty-cell">Nenhum registro encontrado.</td></tr>
                ) : filteredData.map(item => {
                  const agendamentoFormatado = item.dataAgendamento ? (item.dataAgendamento.includes('Fora') ? item.dataAgendamento : new Date(item.dataAgendamento).toLocaleString('pt-BR').slice(0, 16)) : 'Apenas Orçamento';

                  return (
                    <tr key={item.id}>
                      <td>
                        <span className="adm-pill">
                          <i className="adm-dot" data-p={item.prioridade.nivel} />
                          {item.prioridade.label}
                        </span>
                      </td>
                      <td>
                        <div className="adm-name">{item.nome}</div>
                        <div className="adm-meta">
                          <span className="adm-plate">{item.placa}</span>
                          <span>{new Date(item.dataHora).toLocaleDateString('pt-BR')}</span>
                        </div>
                        <div className="adm-links">
                          {item.whatsapp && <a href={`https://wa.me/55${String(item.whatsapp).replace(/\D/g,'')}`} target="_blank" rel="noreferrer" className="adm-link">{ADM_ICONS.whatsapp}WhatsApp</a>}
                          <button onClick={() => setSelectedPlacaForView(item.placa)} className="adm-link">{ADM_ICONS.car}Veículo</button>
                          <button onClick={() => setHistoryFilter(item.placa)} className="adm-link">{ADM_ICONS.history}Histórico</button>
                        </div>
                      </td>
                      <td>
                        <div className="adm-name">{item.servicoDesejado}</div>
                        {item.mecanico_nome && (
                          <>
                            <div className="adm-mech">{item.mecanico_nome}</div>
                            <div className="adm-small">Comissão R$ {admBRL(item.valor_comissao)}</div>
                          </>
                        )}
                        {item.dataAgendamento ? (
                          <div className="adm-small adm-when">{ADM_ICONS.clock}<span>{agendamentoFormatado}</span></div>
                        ) : (
                          <span className="adm-pill adm-pill-sm">Apenas orçamento</span>
                        )}
                      </td>
                      <td>
                        <label className="adm-val">
                          <span className="adm-val-text">R$ {admBRL(item.valor_total)}</span>
                          <input
                            key={item.id + '_' + (item.valor_total || 0)}
                            type="number"
                            defaultValue={item.valor_total}
                            aria-label="Valor do orçamento"
                            onBlur={(e) => {
                              const raw = String(e.target.value ?? '').trim();
                              const numericVal = parseFloat(raw);
                              if (!raw || Number.isNaN(numericVal) || numericVal < 0) {
                                e.target.value = item.valor_total ?? '';
                                return;
                              }
                              handleUpdateValor(item.id, numericVal);
                            }}
                          />
                        </label>
                      </td>
                      <td>
                        {(() => {
                          const parsed = parseAvaliacaoSite(item.avaliacaoSite);
                          const entradaPaga = parseFloat(parsed.entrada_paga) || 0;
                          const saldoPendente = parseFloat(parsed.saldo_pendente) || 0;

                          if (item.pago) {
                            return (
                              <div>
                                <span className="adm-pill"><i className="adm-dot" data-pay="ok" />Pago</span>
                                {item.metodo_pagamento && (
                                  <span className="adm-small adm-pay-meta">
                                    {item.metodo_pagamento}{item.conta_destino ? ` • ${item.conta_destino}` : ''}
                                  </span>
                                )}
                              </div>
                            );
                          }

                          if (entradaPaga > 0 && saldoPendente > 0) {
                            return (
                              <div className="adm-pay-col">
                                <span className="adm-pill"><i className="adm-dot" data-pay="pend" />Entrada R$ {admBRL(entradaPaga)}</span>
                                <span className="adm-small">Resta R$ {admBRL(saldoPendente)}</span>
                                <button onClick={() => setSelectedForPayment(item)} className="adm-btn-mini">
                                  Quitar saldo
                                </button>
                              </div>
                            );
                          }

                          return (
                            <div className="adm-pay-col">
                              <span className="adm-pill"><i className="adm-dot" data-pay="pend" />Não pago</span>
                              <button onClick={() => setSelectedForPayment(item)} className="adm-btn-mini">
                                Dar baixa
                              </button>
                            </div>
                          );
                        })()}
                      </td>
                      <td className="adm-act-td">
                        <div className="adm-act-col">
                          <select
                            className="adm-select"
                            value={item.status}
                            onChange={(e) => handleStatusChange(item.id, e.target.value)}
                          >
                            <option value="Pendente">Pendente</option>
                            <option value="Agendado">Agendado</option>
                            <option value="Finalizado">Finalizado</option>
                          </select>

                          {item.status !== 'Finalizado' && (() => {
                            const { passo, ponto } = parseProgresso(item.status, item.avaliacaoSite);
                            return (
                              <div className="adm-progress">
                                <select
                                  className="adm-select adm-select-sm"
                                  value={passo}
                                  onChange={(e) => handleProgressChange(item.id, { passo: parseInt(e.target.value, 10) })}
                                >
                                  <option value="0">0 - Recebido</option>
                                  <option value="1">1 - Diagnóstico</option>
                                  <option value="2">2 - Manutenção</option>
                                  <option value="3">3 - Fase final</option>
                                </select>

                                <input
                                  key={`${item.id}-${passo}-${ponto}`}
                                  type="text"
                                  className="adm-input adm-input-sm"
                                  defaultValue={ponto}
                                  onBlur={(e) => handleProgressChange(item.id, { ponto: e.target.value })}
                                  placeholder="Nome da etapa..."
                                />
                              </div>
                            );
                          })()}
                        </div>
                      </td>
                      <td>
                        <div className="adm-acts">
                          <button className="adm-ico" onClick={() => setSelectedForEdit(item)} title="Editar orçamento / mecânico / comissão" aria-label="Editar orçamento, mecânico e comissão">{ADM_ICONS.edit}</button>
                          <button className="adm-ico" onClick={() => setSelectedForUpdate(item)} title="Atualizar status com foto" aria-label="Atualizar status com foto">{ADM_ICONS.camera}</button>
                          <button className="adm-ico" onClick={() => setSelectedClientForPDF(item)} title="Gerar PDF" aria-label="Gerar PDF">{ADM_ICONS.pdf}</button>
                          <button className="adm-ico" onClick={() => setSelectedForInvoice(item)} title="Emitir NF" aria-label="Emitir nota fiscal">{ADM_ICONS.invoice}</button>
                          <button className="adm-ico adm-ico-del" onClick={() => handleDeleteAtendimento(item.id)} title="Apagar" aria-label="Apagar orçamento">{ADM_ICONS.trash}</button>
                        </div>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          )}
        </div>
        )}


      {selectedClientForPDF && (
        <PDFGenerator 
          initialData={selectedClientForPDF} 
          onClose={() => setSelectedClientForPDF(null)} 
          onUpdateSuccess={(id, valor) => handleUpdateValor(id, valor)}
        />
      )}

      {selectedForUpdate && (
        <UpdatePhotoModal 
          atendimento={selectedForUpdate}
          onClose={() => setSelectedForUpdate(null)}
          onSuccess={() => {
            setSelectedForUpdate(null);
            alert('Atualização salva e cliente notificado!');
          }}
        />
      )}

      {selectedPlacaForView && (
        <ViewVehicleModal 
          placa={selectedPlacaForView}
          onClose={() => setSelectedPlacaForView(null)}
        />
      )}

      {selectedForInvoice && (
        <InvoiceModal 
          atendimento={selectedForInvoice}
          onClose={() => setSelectedForInvoice(null)}
          onSuccess={() => {
            setSelectedForInvoice(null);
            alert('Nota Fiscal processada com sucesso e enviada ao e-mail do cliente!');
          }}
        />
      )}

      {showQuickRegister && (
        <QuickRegisterModal 
          onClose={() => setShowQuickRegister(false)}
          onUserCreated={() => {
            setShowQuickRegister(false);
          }}
        />
      )}

      {showDirectBudget && (
        <DirectBudgetModal 
          onClose={() => setShowDirectBudget(false)}
          onBudgetCreated={() => {
            fetchAtendimentos();
          }}
        />
      )}

      {selectedForPayment && (
        <ConfirmPaymentModal 
          atendimento={selectedForPayment}
          onClose={() => setSelectedForPayment(null)}
          onPaymentConfirmed={() => {
            setSelectedForPayment(null);
            fetchAtendimentos();
          }}
        />
      )}

      {selectedForEdit && (
        <EditBudgetModal 
          atendimento={selectedForEdit}
          onClose={() => setSelectedForEdit(null)}
          onSaveSuccess={() => {
            setSelectedForEdit(null);
            fetchAtendimentos();
          }}
        />
      )}
    </div>
    </div>
  );
};

export default AdminDashboard;
