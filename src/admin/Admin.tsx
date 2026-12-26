import { useEffect, useRef, useState } from 'react';
import {
  LayoutDashboard,
  CalendarDays,
  Users,
  Wallet,
  Sun,
  Settings,
  ArrowUpRight,
  ArrowDownLeft,
  Plus,
  Search,
  ChevronLeft,
  ChevronRight,
  X,
  Check,
  Clock,
  LogOut,
  ExternalLink,
  Download,
  Ban,
  CalendarCheck,
  ChevronDown,
  Ellipsis,
  MessageCircle,
  CalendarClock,
  Pencil,
  RefreshCw,
} from 'lucide-react';
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
} from 'recharts';
import {
  labels,
  money,
  todayISO,
  dateLabel,
  monthlySummary,
  retainedPayments,
  paid,
  active,
  naturalTimes,
  periods,
} from './domain';
import type { Appointment, Service, Addon, Status, BookingHours } from './domain';
import { defaultBookingHours } from './domain';
import {
  demoMode,
  supabase,
  loadAdmin,
  isAdmin,
  login,
  logout,
  createBooking,
  updateBooking,
  cancelBooking,
  recordPayment,
  saveService,
  saveAddon,
  addBlock,
  removeBlock,
  saveBookingHours,
} from './store';
import type { Data, BookingInput } from './store';
import './admin.css';
import './app.css';
import { cancellationText, matches, matchesSituation, pixStatus } from './agenda';
import { Cancellation } from './Cancellation';
import { AgendaFilters, BookingList, DaySummary, Week } from './DayAgenda';
import { naturalSlotLabel } from './domain';
import { Availability } from './Availability';
import { MonthAvailability } from './MonthAvailability';

type Section = 'overview' | 'agenda' | 'clients' | 'finance' | 'services' | 'settings';
const navigation = [
  { id: 'overview', label: 'Visão geral', Icon: LayoutDashboard },
  { id: 'agenda', label: 'Agenda', Icon: CalendarDays },
  { id: 'clients', label: 'Clientes', Icon: Users },
  { id: 'finance', label: 'Financeiro', Icon: Wallet },
  { id: 'services', label: 'Serviços', Icon: Sun },
  { id: 'settings', label: 'Configurações', Icon: Settings },
] as const;
const monthName = (m: string) =>
  new Date(m + '-01T12:00:00').toLocaleDateString('pt-BR', { month: 'long', year: 'numeric' });
const blockLabel = (time: string) => {
  if (time === 'Cabine' || time === 'Bronze natural') return time + ' • dia inteiro';
  if (time === 'dia') return 'Dia inteiro';
  if (naturalTimes.includes(time)) return `${naturalSlotLabel(time)} • bronze natural`;
  if (time === periods[0]) return 'Manhã (08h às 12h) • cabine e clareamento';
  if (time === periods[1]) return 'Tarde (15h às 20h) • cabine e clareamento';
  return `${time} • 1 hora`;
};
const initial = (s: string) =>
  s
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((x) => x[0])
    .join('')
    .toUpperCase();
const iconSize = 18;
function whatsapp(phone: string) {
  const n = phone.replace(/\D/g, '');
  return 'https://wa.me/' + (n.length > 11 ? n : '55' + n);
}
function catalogId() {
  if (crypto.randomUUID) return crypto.randomUUID();
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  bytes[6] = (bytes[6] & 15) | 64;
  bytes[8] = (bytes[8] & 63) | 128;
  const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

function Modal({
  title,
  close,
  children,
}: {
  title: string;
  close: () => void;
  children: React.ReactNode;
}) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const prev = document.activeElement as HTMLElement;
    document.body.style.overflow = 'hidden';
    ref.current?.querySelector<HTMLElement>('input,button')?.focus();
    return () => {
      if (!document.querySelector('.adm-overlay')) document.body.style.overflow = '';
      prev?.focus({ preventScroll: true });
    };
  }, []);
  return (
    <div
      className="adm-overlay"
      onClick={(e) => {
        if (e.target === e.currentTarget) close();
      }}
      onKeyDown={(e) => {
        if (e.key === 'Escape') close();
        if (e.key === 'Tab') {
          const els = Array.from(
            ref.current?.querySelectorAll<HTMLElement>(
              'button:not(:disabled),input:not(:disabled),select:not(:disabled),textarea:not(:disabled),a[href],summary'
            ) || []
          );
          const visible = els.filter((el) => el.getClientRects().length);
          const first = visible[0],
            last = visible.at(-1);
          if (e.shiftKey && document.activeElement === first) {
            e.preventDefault();
            last?.focus();
          } else if (!e.shiftKey && document.activeElement === last) {
            e.preventDefault();
            first?.focus();
          }
        }
      }}
    >
      <div ref={ref} className="adm-modal" role="dialog" aria-modal="true" aria-label={title}>
        <header>
          <h2>{title}</h2>
          <button type="button" className="adm-icon" onClick={close} aria-label="Fechar">
            <X size={20} />
          </button>
        </header>
        {children}
      </div>
    </div>
  );
}

function Badge({ status }: { status: Status }) {
  return (
    <span className={'adm-badge ' + status}>
      <i />
      {labels[status]}
    </span>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="adm-field">
      <span>{label}</span>
      {children}
    </label>
  );
}

export function Admin() {
  const [authorized, setAuthorized] = useState<boolean | null>(null);
  const [data, setData] = useState<Data | null>(null);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);
  const [section, setSection] = useState<Section>('agenda');
  const [mobileMenu, setMobileMenu] = useState(false);
  const [month, setMonth] = useState(todayISO().slice(0, 7));
  const [day, setDay] = useState(todayISO());
  const [search, setSearch] = useState('');
  const [clientPage, setClientPage] = useState(1);
  useEffect(() => setClientPage(1), [search]);
  const [status, setStatus] = useState('todos');
  const [onlyDay, setOnlyDay] = useState(true);
  const [detail, setDetail] = useState<Appointment | null>(null);
  const [view, setView] = useState<'list' | 'free' | 'calendar'>('list');
  const [detailTab, setDetailTab] = useState<'edit' | 'pay' | 'history'>('edit');
  const [reschedule, setReschedule] = useState(false);
  const [original, setOriginal] = useState<Appointment | null>(null);
  const [catalogTab, setCatalogTab] = useState<'services' | 'extras'>('services');
  const [settingsTab, setSettingsTab] = useState<'blocks' | 'hours'>('blocks');
  const [clientHistory, setClientHistory] = useState<string | null>(null);
  const [pastBlocks, setPastBlocks] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [detailReady, setDetailReady] = useState(false);
  const [balanceOnly, setBalanceOnly] = useState(false);
  const [requestedService, setAvailabilityService] = useState('solazul');
  const availabilityService =
    data?.services.find((s) => s.active && s.id === requestedService)?.id ||
    data?.services.find((s) => s.active)?.id ||
    '';
  const [availabilityTime, setAvailabilityTime] = useState('');
  const [availabilityReady, setAvailabilityReady] = useState(false);
  const [availabilityRevision, setAvailabilityRevision] = useState(0);
  const [newBooking, setNewBooking] = useState<Pick<BookingInput, 'name' | 'phone'> | null>(null);
  const [editService, setEditService] = useState<Service | null>(null);
  const [editAddon, setEditAddon] = useState<Addon | null>(null);
  const [financeView, setFinanceView] = useState<'received' | 'pending'>('received');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState<null | { appointment: Appointment; status: Status }>(null);
  const [payAmount, setPayAmount] = useState('');
  const [payDate, setPayDate] = useState(todayISO());
  const [payMethod, setPayMethod] = useState('Pix');
  const [blockDate, setBlockDate] = useState(todayISO());
  const [blockType, setBlockType] = useState('dia');
  const [blockClock, setBlockClock] = useState('08:00');
  const [blockSlot, setBlockSlot] = useState(naturalTimes[0]);
  const [blockReason, setBlockReason] = useState('');

  const refreshId = useRef(0);
  const refresh = async () => {
    const id = ++refreshId.current;
    setRefreshing(true);
    try {
      const latest = await loadAdmin();
      if (id !== refreshId.current) return;
      setData(latest);
      setAvailabilityRevision((v) => v + 1);
    } catch (e) {
      if (id === refreshId.current) setError((e as Error).message);
    } finally {
      if (id === refreshId.current) setRefreshing(false);
    }
  };

  useEffect(() => {
    document.title = 'Admin • LA MELANINA';
    isAdmin()
      .then(setAuthorized)
      .catch((e) => {
        setError(e.message);
        setAuthorized(false);
      });
  }, []);

  useEffect(() => {
    if (!supabase) return;
    const { data: subscription } = supabase.auth.onAuthStateChange((_event, session) => {
      if (!session) {
        refreshId.current++;
        setDetail(null);
        setOriginal(null);
        setConfirm(null);
        setClientHistory(null);
        setMobileMenu(false);
        setNewBooking(null);
        setEditAddon(null);
        setEditService(null);
        setPassword('');
        setAuthorized(false);
        setData(null);
      }
    });
    return () => subscription.subscription.unsubscribe();
  }, []);

  useEffect(() => {
    if (!authorized) return;
    refresh();
    const listener = () => {
      if (!document.hidden) void refresh();
    };
    document.addEventListener('visibilitychange', listener);
    window.addEventListener('storage', listener);
    window.addEventListener('melanina-change', listener);
    const interval = setInterval(listener, 30000);
    return () => {
      clearInterval(interval);
      document.removeEventListener('visibilitychange', listener);
      window.removeEventListener('storage', listener);
      window.removeEventListener('melanina-change', listener);
    };
  }, [authorized]);

  useEffect(() => {
    if (notice) {
      const t = setTimeout(() => setNotice(''), 2600);
      return () => clearTimeout(t);
    }
  }, [notice]);

  async function endSession() {
    if (busy) return;
    setBusy(true);
    try {
      await logout();
      setAuthorized(false);
      setData(null);
      setMobileMenu(false);
      setError('');
      setSection('agenda');
      resetFilters();
      selectDay(todayISO());
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  async function run(action: () => Promise<unknown>, message: string, close?: () => void) {
    if (busy) return;
    setBusy(true);
    setError('');
    try {
      await action();
      close?.();
      setNotice(message);
      // A failed reload must not invite a second payment or duplicate reservation.
      if (authorized) await refresh();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  function openDetail(a: Appointment, tab: 'edit' | 'pay' = 'edit') {
    setError('');
    setNotice('');
    setOriginal(a);
    setReschedule(false);
    setDetailReady(false);
    setDetailTab(tab);
    setPayMethod('Pix');
    setDetail(structuredClone(a));
    setPayAmount(String(Math.max(0, a.amount - paid(a))));
    setPayDate(todayISO());
  }

  const rows = data?.appointments || [];
  const dirty = !!(detail && original && JSON.stringify(detail) !== JSON.stringify(original));
  const timeChanged = !!(
    detail &&
    original &&
    (detail.time !== original.time || detail.date !== original.date)
  );
  const changedElsewhere =
    !!original &&
    !!detail &&
    JSON.stringify(rows.find((a) => a.id === original.id)) !== JSON.stringify(original);
  function closeDetail() {
    if (!busy && (!dirty || window.confirm('Descartar as alterações deste agendamento?'))) {
      setError('');
      setDetail(null);
    }
  }
  function newAppointment() {
    setError('');
    setNotice('');
    if (view !== 'free') setAvailabilityTime('');
    setNewBooking({ name: '', phone: '' });
  }
  function selectDay(next: string) {
    setDay(next);
    setMonth(next.slice(0, 7));
    setOnlyDay(true);
    setAvailabilityTime('');
    setAvailabilityReady(false);
  }
  function resetFilters() {
    setStatus('todos');
    setSearch('');
    setBalanceOnly(false);
    setOnlyDay(true);
  }
  function showBlocks() {
    setBlockDate(day);
    setSettingsTab('blocks');
    switchSection('settings');
  }
  const summary = monthlySummary(rows, month);
  const monthRows = rows.filter((a) => a.date.startsWith(month));
  const dayRows = rows
    .filter((a) => a.date === day && active(a.status))
    .sort((a, b) => a.time.localeCompare(b.time));
  const filtered = monthRows
    .filter(
      (a) =>
        (!onlyDay || a.date === day) &&
        (!balanceOnly || (active(a.status) && paid(a) < a.amount)) &&
        matchesSituation(a, status) &&
        matches(search, a.name, a.phone, a.serviceName)
    )
    .sort((a, b) => (a.date + a.time).localeCompare(b.date + b.time));

  const clients =
    section !== 'clients'
      ? []
      : Object.values(
          rows.reduce<
            Record<
              string,
              {
                name: string;
                phone: string;
                visits: number;
                total: number;
                last: string;
                appointments: Appointment[];
              }
            >
          >((acc, a) => {
            if (a.status === 'cancelado') return acc;
            const key = a.phone || a.name.toLowerCase().trim();
            const c = (acc[key] ||= {
              name: a.name,
              phone: a.phone,
              visits: 0,
              total: 0,
              last: a.date,
              appointments: [],
            });
            if (a.status === 'concluido') c.visits++;
            c.total += paid(a);
            c.last = c.last > a.date ? c.last : a.date;
            c.appointments.push(a);
            return acc;
          }, Object.create(null))
        )
          .filter((c) => matches(search, c.name, c.phone))
          .sort((a, b) => a.name.localeCompare(b.name, 'pt-BR'));

  const clientPageCount = Math.max(1, Math.ceil(clients.length / 12));
  const currentClientPage = Math.min(clientPage, clientPageCount);
  const visibleClients = clients.slice((currentClientPage - 1) * 12, currentClientPage * 12);

  function exportCSV() {
    const headers =
      section === 'finance'
        ? financeView === 'pending'
          ? ['Cliente', 'Serviço', 'Data do atendimento', 'Total', 'Recebido', 'Saldo']
          : ['Cliente', 'Serviço', 'Data do pagamento', 'Forma', 'Valor']
        : ['Cliente', 'Telefone', 'Serviço', 'Data', 'Horário', 'Situação', 'Valor', 'Recebido'];
    const content =
      section === 'finance'
        ? financeView === 'pending'
          ? monthRows
              .filter((a) => active(a.status) && paid(a) < a.amount)
              .map((a) => [
                a.name,
                a.serviceName,
                a.date,
                a.amount.toFixed(2),
                paid(a).toFixed(2),
                (a.amount - paid(a)).toFixed(2),
              ])
          : rows.flatMap((a) =>
              retainedPayments(a)
                .filter((p) => p.date.startsWith(month))
                .map((p) => [a.name, a.serviceName + (a.status === 'cancelado' ? ' (cancelado)' : ''), p.date, p.method, p.amount.toFixed(2)])
            )
        : filtered.map((a) => [
            a.name,
            a.phone,
            a.serviceName,
            a.date,
            a.time,
            labels[a.status],
            a.amount.toFixed(2),
            paid(a).toFixed(2),
          ]);
    const escape = (v: unknown) =>
      '"' +
      String(v)
        .replace(/^[=+@-]/, "'$&")
        .replaceAll('"', '""') +
      '"';
    const blob = new Blob(
      ['\ufeff' + [headers, ...content].map((r) => r.map(escape).join(';')).join('\r\n')],
      {
        type: 'text/csv;charset=utf-8',
      }
    );
    const link = document.createElement('a');
    link.href = URL.createObjectURL(blob);
    link.download = `la-melanina-${section}-${month}.csv`;
    link.click();
    URL.revokeObjectURL(link.href);
  }

  function shiftMonth(delta: number) {
    const d = new Date(month + '-01T12:00:00');
    d.setMonth(d.getMonth() + delta);
    const m = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
    setMonth(m);
    setDay(m + '-01');
    setAvailabilityTime('');
  }

  function switchSection(id: Section) {
    setSection(id);
    setNotice('');
    setMobileMenu(false);
    setView('list');
    setClientHistory(null);
    setAvailabilityTime('');
    setError('');
    setCatalogTab('services');
    resetFilters();
    window.scrollTo({ top: 0, behavior: 'instant' });
  }

  function renderBookings(list: Appointment[], byDay = true, canReset = false) {
    return (
      <BookingList
        list={list}
        byDay={byDay}
        open={(a) => openDetail(a)}
        create={newAppointment}
        reset={
          canReset && (search || balanceOnly || status !== 'todos' || !onlyDay)
            ? resetFilters
            : undefined
        }
      />
    );
  }

  if (authorized === null) return <div className="adm-login">Carregando painel…</div>;
  if (!authorized)
    return (
      <div className="adm-login">
        <div className="adm-login-card">
          <div className="adm-logo">
            LA MELANINA<span>ESTÚDIO DE BRONZE</span>
          </div>
          <div className="adm-login-icon">
            <Sun size={30} />
          </div>
          <h1>Acessar painel</h1>

          {error && (
            <div className="adm-alert" role="alert">
              {error}
            </div>
          )}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              run(async () => {
                await login(email, password);
                setAuthorized(true);
              }, 'Bem-vinda ao painel.');
            }}
          >
            <Field label="E-mail">
              <input
                type="email"
                required
                autoComplete="username"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="seu@email.com"
              />
            </Field>
            <Field label="Senha">
              <input
                type="password"
                required
                autoComplete="current-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Sua senha"
              />
            </Field>
            <button disabled={busy || !supabase} className="adm-button primary full">
              {busy ? 'Entrando…' : 'Entrar no painel'}
              <ArrowUpRight size={18} />
            </button>
          </form>
          {demoMode && (
            <div className="adm-demo-login">
              <p>Demonstração local • dados fictícios</p>
              <button
                className="adm-button"
                onClick={() => {
                  sessionStorage.setItem('melanina-demo-access', 'yes');
                  setAuthorized(true);
                }}
              >
                Explorar demonstração <ArrowUpRight size={18} />
              </button>
            </div>
          )}
          {!supabase && !demoMode && <p>Configure a conexão com Supabase para acessar.</p>}
          <a href="/">Voltar ao site</a>
        </div>
      </div>
    );

  return (
    <div className="adm-shell">
      {/* Sidebar Desktop */}
      <aside className="adm-sidebar">
        <a href="/admin" className="adm-logo">
          LA MELANINA<span>ESTÚDIO DE BRONZE</span>
        </a>
        <nav>
          {navigation.map(({ id, label, Icon }) => (
            <button
              className={section === id ? 'selected' : ''}
              key={id}
              onClick={() => switchSection(id)}
            >
              <Icon size={iconSize} />
              {label}
              {id === 'agenda' && (
                <span className="adm-count" title="Pendentes no dia selecionado">
                  {dayRows.filter((a) => a.status === 'pendente').length}
                </span>
              )}
            </button>
          ))}
        </nav>
        <div className="adm-sidebar-bottom">
          <a href="/" target="_blank" rel="noreferrer">
            <ExternalLink size={17} /> Ver meu site
          </a>
          <button onClick={endSession}>
            <LogOut size={17} /> Sair do painel
          </button>
          <div className="adm-owner">
            <span className="adm-avatar">LM</span>
            <span>
              <strong>La Melanina</strong>
              <small>Administradora</small>
            </span>
          </div>
        </div>
      </aside>

      <nav className="adm-mobile-nav" aria-label="Navegação principal">
        {(
          [
            ['agenda', 'Agenda', CalendarDays],
            ['clients', 'Clientes', Users],
            ['new', 'Novo', Plus],
            ['finance', 'Caixa', Wallet],
            ['more', 'Mais', Ellipsis],
          ] as const
        ).map(([id, label, Icon]) => {
          const chosen =
            id === 'more'
              ? mobileMenu || ['overview', 'services', 'settings'].includes(section)
              : section === id;
          return (
            <button
              key={id}
              className={id === 'new' ? 'lm-new' : chosen ? 'selected' : ''}
              aria-current={chosen ? 'page' : undefined}
              aria-label={id === 'new' ? 'Novo agendamento' : label}
              disabled={id === 'new' && (!data || busy)}
              onClick={() =>
                id === 'more'
                  ? setMobileMenu(true)
                  : id === 'new'
                    ? newAppointment()
                    : switchSection(id)
              }
            >
              <Icon size={22} />
              <span>{label}</span>
            </button>
          );
        })}
      </nav>
      {mobileMenu && (
        <Modal title="Mais opções" close={() => setMobileMenu(false)}>
          <div className="lm-menu">
            <button onClick={showBlocks}>
              <Ban /> Bloqueios <ChevronRight />
            </button>
            <button
              onClick={() => {
                setSettingsTab('hours');
                switchSection('settings');
              }}
            >
              <Clock />
              Horários de funcionamento <ChevronRight />
            </button>
            <button onClick={() => switchSection('services')}>
              <Sun />
              Serviços e preços <ChevronRight />
            </button>
            <button onClick={() => switchSection('overview')}>
              <LayoutDashboard />
              Visão geral <ChevronRight />
            </button>
            <a href="/" target="_blank" rel="noreferrer">
              <ExternalLink />
              Ver site <ChevronRight />
            </a>
            <button onClick={endSession}>
              <LogOut />
              Sair do painel
            </button>
          </div>
        </Modal>
      )}

      <div className="adm-content">
        <main className="adm-main">
          <header className="lm-mast">
            <div className="lm-heading">
              <div>
                <span>
                  <Sun size={16} />
                  La Melanina
                </span>
                <h1>{navigation.find((n) => n.id === section)?.label}</h1>
              </div>
              <button
                title="Atualizar"
                className="lm-reload"
                aria-label="Atualizar dados"
                disabled={refreshing || busy}
                onClick={() => {
                  setError('');
                  void refresh();
                }}
              >
                <RefreshCw size={18} />
              </button>
              <button
                disabled={!data || busy}
                className="adm-button primary lm-create"
                onClick={newAppointment}
              >
                <Plus size={18} />
                Novo agendamento
              </button>
            </div>
            {section === 'agenda' && view !== 'calendar' && (
              <Week rows={rows} day={day} select={selectDay} />
            )}
          </header>
          {error && (
            <div className="adm-alert" role="alert">
              {error}
              <button onClick={() => setError('')} aria-label="Dispensar erro">
                <X size={16} />
              </button>
            </div>
          )}

          {notice && !detail && !newBooking && !editService && !editAddon && !mobileMenu && (
            <div className="adm-toast" role="status">
              <Check size={18} />
              {notice}
            </div>
          )}

          {!data ? (
            <div className="adm-empty">
              <p>{error ? 'Não foi possível carregar a agenda.' : 'Carregando seus dados…'}</p>
              <button className="adm-button" onClick={refresh}>
                <RefreshCw size={16} /> Tentar carregar
              </button>
            </div>
          ) : (
            <>
              {(['overview', 'finance'].includes(section) ||
                (section === 'agenda' && view === 'calendar')) && (
                <div className="adm-period-row">
                  <span>
                    <span className="adm-online" />{' '}
                    {section === 'overview'
                      ? 'Seu estúdio em números'
                      : section === 'finance'
                        ? 'Resumo do período'
                        : 'Consultar mês'}
                  </span>
                  <div className="adm-period">
                    <button onClick={() => shiftMonth(-1)} aria-label="Mês anterior">
                      <ChevronLeft size={17} />
                    </button>
                    <CalendarDays size={16} />
                    <label>
                      <span className="adm-sr-only">Mês do relatório</span>
                      <input
                        type="month"
                        value={month}
                        onInput={(e) => {
                          if (e.currentTarget.value) selectDay(e.currentTarget.value + '-01');
                        }}
                      />
                    </label>
                    <button onClick={() => shiftMonth(1)} aria-label="Próximo mês">
                      <ChevronRight size={17} />
                    </button>
                  </div>
                </div>
              )}

              {section === 'overview' && (
                <div className="adm-stats">
                  {[
                    {
                      label: 'Recebido no mês',
                      value: money(summary.received),
                      Icon: Wallet,
                      tag: 'Pagamentos registrados',
                      color: 'green',
                    },
                    {
                      label: 'A receber no mês',
                      value: money(summary.expected),
                      Icon: ArrowDownLeft,
                      tag: 'Saldo dos agendamentos',
                      color: 'gold',
                    },
                    {
                      label: 'Atendimentos concluídos',
                      value: String(summary.completed).padStart(2, '0'),
                      Icon: CalendarCheck,
                      tag: `${money(summary.revenue)} em serviços`,
                      color: 'rose',
                    },
                    {
                      label: 'Agendamentos no mês',
                      value: String(summary.bookings).padStart(2, '0'),
                      Icon: CalendarDays,
                      tag: monthName(month),
                      color: 'purple',
                    },
                  ].map((x) => (
                    <div className="adm-stat" key={x.label}>
                      <div>
                        <span>{x.label}</span>
                        <span className={'adm-stat-icon ' + x.color}>
                          <x.Icon size={19} />
                        </span>
                      </div>
                      <strong>{x.value}</strong>
                      <small>{x.tag}</small>
                    </div>
                  ))}
                </div>
              )}

              {section === 'overview' && (
                <div className="adm-overview-flow">
                  <div className="adm-overview-grid">
                    <section className="adm-card adm-chart">
                      <div className="adm-card-heading">
                        <div>
                          <h2>Seu crescimento, dia a dia</h2>
                          <p>Recebimentos de {monthName(month)}</p>
                        </div>
                        <span className="adm-chart-legend">
                          <i />
                          Valor recebido
                        </span>
                      </div>
                      <RevenueChart rows={rows} month={month} />
                      <div className="adm-chart-footer">
                        <button onClick={() => switchSection('finance')}>
                          Ver financeiro <ArrowUpRight size={15} />
                        </button>
                      </div>
                    </section>
                    <section className="adm-card adm-calendar-card">
                      <div className="adm-card-heading">
                        <h2>Sua agenda</h2>
                        <CalendarDays size={18} />
                      </div>
                      <MiniCalendar
                        month={month}
                        day={day}
                        rows={rows}
                        onDay={(d) => {
                          setDay(d);
                        }}
                        onShift={shiftMonth}
                      />
                      <div className="adm-calendar-legend">
                        <span>
                          <i /> Com atendimento
                        </span>
                      </div>
                      <button
                        className="adm-button adm-month-shortcut"
                        onClick={() => {
                          switchSection('agenda');
                          setView('calendar');
                        }}
                      >
                        Ver disponibilidade do mês
                      </button>
                    </section>
                  </div>

                  <section className="adm-card adm-day-card">
                    <div className="adm-card-heading">
                      <div>
                        <h2>
                          {day === todayISO() ? 'Agenda de hoje' : 'Agenda de ' + dateLabel(day)}{' '}
                          <span className="adm-inline-count">{dayRows.length}</span>
                        </h2>
                        <p>
                          {new Date(day + 'T12:00:00').toLocaleDateString('pt-BR', {
                            weekday: 'long',
                            day: 'numeric',
                            month: 'long',
                          })}
                        </p>
                      </div>
                      <button
                        className="adm-text-button"
                        onClick={() => {
                          switchSection('agenda');
                          setOnlyDay(true);
                          setMonth(day.slice(0, 7));
                        }}
                      >
                        Ver agenda completa <ArrowUpRight size={16} />
                      </button>
                    </div>
                    {renderBookings(dayRows)}
                  </section>
                </div>
              )}

              {section === 'agenda' && (
                <>
                  <div className="lm-tabs" role="group" aria-label="Agenda">
                    <button
                      aria-pressed={view === 'list'}
                      onClick={() => {
                        setView('list');
                        setAvailabilityTime('');
                      }}
                    >
                      Atendimentos
                    </button>
                    <button
                      aria-pressed={view === 'free'}
                      onClick={() => {
                        setView('free');
                        setAvailabilityTime('');
                        setOnlyDay(true);
                      }}
                    >
                      Vagas livres
                    </button>
                    <button aria-pressed={view === 'calendar'} onClick={() => setView('calendar')}>
                      Ver mês
                    </button>
                  </div>
                  {view === 'calendar' && (
                    <MonthAvailability
                      data={data}
                      month={month}
                      selected={day}
                      serviceId={availabilityService}
                      onService={(id) => {
                        setAvailabilityService(id);
                        setAvailabilityTime('');
                      }}
                      onDay={(date) => {
                        selectDay(date);
                        resetFilters();
                        setView('free');
                        window.scrollTo({ top: 0, behavior: 'instant' });
                      }}
                    />
                  )}
                  {view !== 'calendar' && (
                    <div className="lm-agenda-layout">
                      <div>
                        {data.blocks
                          .filter((b) => b.date === day && (onlyDay || view === 'free'))
                          .map((b) => (
                            <button className="lm-block" key={b.id} onClick={showBlocks}>
                              <Ban size={16} />
                              <span>Bloqueio · {blockLabel(b.time)}</span>
                              <ChevronRight size={16} />
                            </button>
                          ))}
                        {view === 'list' && (
                          <>
                            <AgendaFilters
                              {...{
                                status,
                                setStatus,
                                search,
                                setSearch,
                                balanceOnly,
                                setBalanceOnly,
                                onlyDay,
                                setOnlyDay,
                                exportCSV,
                              }}
                            />
                            <div className="lm-day-title">
                              <h2>
                                {onlyDay
                                  ? (day === todayISO()
                                      ? 'Hoje'
                                      : new Date(day + 'T12:00:00').toLocaleDateString('pt-BR', {
                                          weekday: 'long',
                                        })) +
                                    ', ' +
                                    Number(day.slice(-2)) +
                                    ' de ' +
                                    new Date(day + 'T12:00:00').toLocaleDateString('pt-BR', {
                                      month: 'long',
                                    })
                                  : monthName(month)}
                              </h2>
                              {onlyDay && (
                                <button onClick={showBlocks}>
                                  <Ban size={15} />
                                  Bloquear
                                </button>
                              )}
                            </div>
                            {renderBookings(filtered, onlyDay, true)}
                          </>
                        )}
                        {view === 'free' && !availabilityService && (
                          <p className="lm-blank adm-empty">
                            Cadastre um serviço ativo para consultar as vagas.
                          </p>
                        )}
                        {view === 'free' && availabilityService && (
                          <section className="adm-card adm-availability-panel">
                            <div>
                              <Field label="Serviço">
                                <select
                                  value={availabilityService}
                                  onChange={(e) => {
                                    setAvailabilityService(e.target.value);
                                    setAvailabilityTime('');
                                  }}
                                >
                                  {data.services
                                    .filter((s) => s.active)
                                    .map((s) => (
                                      <option value={s.id} key={s.id}>
                                        {s.name}
                                      </option>
                                    ))}
                                </select>
                              </Field>
                            </div>
                            <Availability
                              date={day}
                              serviceId={availabilityService}
                              value={availabilityTime}
                              onChange={setAvailabilityTime}
                              revision={availabilityRevision}
                              onReady={setAvailabilityReady}
                            />
                            <button
                              className="adm-button primary"
                              disabled={!availabilityTime || !availabilityReady}
                              onClick={() => {
                                setError('');
                                setNewBooking({ name: '', phone: '' });
                              }}
                            >
                              Agendar nesta vaga
                            </button>
                          </section>
                        )}
                      </div>
                      <aside className="lm-side">
                        <details
                          className="lm-daily"
                          open={window.matchMedia('(min-width: 1140px)').matches}
                        >
                          <summary>
                            Resumo de {dateLabel(day)} <ChevronDown size={18} />
                          </summary>
                          <DaySummary day={day} rows={rows} />
                        </details>
                        <button className="adm-button" onClick={showBlocks}>
                          <Ban size={16} />
                          Gerenciar bloqueios
                        </button>
                      </aside>
                    </div>
                  )}
                </>
              )}

              {section === 'clients' && (
                <>
                  <div className="adm-filters standalone">
                    <label className="adm-search">
                      <Search size={17} />
                      <input
                        aria-label="Buscar clientes"
                        value={search}
                        onChange={(e) => setSearch(e.target.value)}
                        placeholder="Buscar por nome ou telefone…"
                      />
                    </label>
                    <span>
                      {clients.length} {clients.length === 1 ? 'cliente' : 'clientes'}
                    </span>
                  </div>

                  <div className="lm-list">
                    {visibleClients.map((c) => (
                      <button
                        className="lm-customer"
                        key={c.phone || c.name}
                        onClick={() => setClientHistory(c.phone || c.name.toLowerCase().trim())}
                      >
                        <span className="adm-avatar">{initial(c.name)}</span>
                        <span>
                          <strong>{c.name}</strong>
                          <small>{c.phone || 'Sem telefone'}</small>
                        </span>
                        <span>
                          <small>Última reserva</small>
                          {dateLabel(c.last)}
                        </span>
                        <ChevronRight size={17} />
                      </button>
                    ))}
                  </div>
                  {clientHistory &&
                    !detail &&
                    !newBooking &&
                    clients
                      .filter((c) => (c.phone || c.name.toLowerCase().trim()) === clientHistory)
                      .map((c) => (
                        <Modal
                          key={clientHistory}
                          title={c.name}
                          close={() => setClientHistory(null)}
                        >
                          <div className="lm-client-history">
                            <p>
                              {c.visits} atendimentos · {money(c.total)} recebidos
                            </p>
                            {c.phone && (
                              <a
                                href={whatsapp(c.phone)}
                                target="_blank"
                                rel="noreferrer"
                                className="adm-button"
                              >
                                <MessageCircle size={16} />
                                WhatsApp · {c.phone}
                              </a>
                            )}
                            <button
                              className="adm-button primary"
                              onClick={() => {
                                setError('');
                                setNewBooking({ name: c.name, phone: c.phone });
                              }}
                            >
                              <Plus size={16} />
                              Agendar
                            </button>
                            {renderBookings(c.appointments, false)}
                          </div>
                        </Modal>
                      ))}
                  {clients.length > 0 && (
                    <nav className="adm-client-pagination" aria-label="Páginas de clientes">
                      <span aria-live="polite">
                        {(currentClientPage - 1) * 12 + 1}–
                        {Math.min(currentClientPage * 12, clients.length)} de {clients.length}{' '}
                        clientes
                      </span>
                      <div>
                        <button
                          className="adm-button"
                          disabled={currentClientPage === 1}
                          onClick={() => setClientPage(currentClientPage - 1)}
                        >
                          Anterior
                        </button>
                        <span>
                          Página {currentClientPage} de {clientPageCount}
                        </span>
                        <button
                          className="adm-button"
                          disabled={currentClientPage === clientPageCount}
                          onClick={() => setClientPage(currentClientPage + 1)}
                        >
                          Próxima
                        </button>
                      </div>
                    </nav>
                  )}
                  {!clients.length && <div className="adm-empty">Nenhuma cliente encontrada.</div>}
                </>
              )}

              {section === 'finance' && (
                <div className="adm-finance">
                  <details className="lm-reports">
                    <summary>
                      Gráfico e serviços concluídos <ChevronDown size={18} />
                    </summary>
                    <div className="adm-overview-grid">
                      <section className="adm-card adm-chart">
                        <div className="adm-card-heading">
                          <h2>Entradas do mês</h2>
                          <Wallet size={19} />
                        </div>
                        <RevenueChart rows={rows} month={month} />
                      </section>
                      <section className="adm-card">
                        <div className="adm-card-heading">
                          <h2>Serviços concluídos</h2>
                          <Sun size={19} />
                        </div>
                        <div className="adm-service-ranking">
                          {data.services.map((s) => {
                            const n = monthRows.filter(
                              (a) => a.serviceId === s.id && a.status === 'concluido'
                            );
                            return n.length ? (
                              <div key={s.id}>
                                <span>
                                  {s.name}
                                  <small>{n.length} atendimento(s)</small>
                                </span>
                                <strong>{money(n.reduce((v, a) => v + a.amount, 0))}</strong>
                              </div>
                            ) : null;
                          })}
                          {!summary.completed && <p>Nenhum atendimento concluído neste mês.</p>}
                        </div>
                      </section>
                    </div>
                  </details>
                  <section className="adm-card">
                    <div className="adm-card-heading">
                      <div>
                        <h2>{financeView === 'received' ? 'Recebimentos' : 'Valores a receber'}</h2>
                        <p>
                          {financeView === 'received'
                            ? 'Pagamentos pela data de recebimento.'
                            : 'Saldo dos agendamentos ativos no mês selecionado.'}
                        </p>
                      </div>
                      <button className="adm-button" onClick={exportCSV}>
                        <Download size={16} /> Exportar CSV
                      </button>
                    </div>
                    <div
                      className="adm-finance-tabs"
                      role="group"
                      aria-label="Movimentações financeiras"
                    >
                      <button
                        className={'adm-button ' + (financeView === 'received' ? 'primary' : '')}
                        aria-pressed={financeView === 'received'}
                        onClick={() => setFinanceView('received')}
                      >
                        Recebido · {money(summary.received)}
                      </button>
                      <button
                        className={'adm-button ' + (financeView === 'pending' ? 'primary' : '')}
                        aria-pressed={financeView === 'pending'}
                        onClick={() => setFinanceView('pending')}
                      >
                        A receber · {money(summary.expected)}
                      </button>
                    </div>
                    {financeView === 'pending' ? (
                      <div className="adm-finance-list">
                        {monthRows
                          .filter((a) => active(a.status) && paid(a) < a.amount)
                          .sort((a, b) => (a.date + a.time).localeCompare(b.date + b.time))
                          .map((a) => (
                            <article className="adm-finance-entry" key={a.id}>
                              <div>
                                <button className="adm-text-button" onClick={() => openDetail(a)}>
                                  {a.name}
                                </button>
                                <p>{a.serviceName}</p>
                                <small>
                                  {dateLabel(a.date)} · {naturalSlotLabel(a.time)}
                                </small>
                              </div>
                              <div className="adm-finance-value">
                                <strong>{money(a.amount - paid(a))}</strong>
                                <small>Recebido: {money(paid(a))}</small>
                                <button
                                  className="adm-button primary"
                                  onClick={() => openDetail(a, 'pay')}
                                >
                                  Receber
                                </button>
                              </div>
                            </article>
                          ))}
                        {summary.expected === 0 && (
                          <div className="adm-empty">Nenhum saldo a receber neste mês.</div>
                        )}
                      </div>
                    ) : (
                      <>
                        <div className="adm-finance-list adm-finance-mobile">
                          {rows
                            .flatMap((a) =>
                              retainedPayments(a)
                                .filter((p) => p.date.startsWith(month))
                                .map((p) => ({ a, p }))
                            )
                            .sort((x, y) => y.p.date.localeCompare(x.p.date))
                            .map(({ a, p }) => (
                              <article className="adm-finance-entry" key={p.id}>
                                <div>
                                  <button className="adm-text-button" onClick={() => openDetail(a)}>
                                    {a.name}
                                  </button>
                                  <p>{a.serviceName}</p>
                                  <small>
                                    {dateLabel(p.date)} · {p.method}{a.status === 'cancelado' && ' · Cancelado, valor retido'}
                                  </small>
                                </div>
                                <strong>{money(p.amount)}</strong>
                              </article>
                            ))}
                        </div>
                        <div className="adm-table-wrap">
                          <table className="adm-table">
                            <thead>
                              <tr>
                                <th>Cliente</th>
                                <th>Serviço</th>
                                <th>Data</th>
                                <th>Forma</th>
                                <th>Recebido</th>
                              </tr>
                            </thead>
                            <tbody>
                              {rows.flatMap((a) =>
                                retainedPayments(a)
                                  .filter((p) => p.date.startsWith(month))
                                  .map((p) => (
                                    <tr key={p.id}>
                                      <td>
                                        <button
                                          className="adm-text-button"
                                          onClick={() => openDetail(a)}
                                        >
                                          {a.name}
                                        </button>
                                      </td>
                                      <td>{a.serviceName}{a.status === 'cancelado' && ' · Cancelado, valor retido'}</td>
                                      <td>{dateLabel(p.date)}</td>
                                      <td>
                                        <span className="adm-badge confirmado">{p.method}</span>
                                      </td>
                                      <td>
                                        <strong>{money(p.amount)}</strong>
                                      </td>
                                    </tr>
                                  ))
                              )}
                            </tbody>
                          </table>
                        </div>
                        {summary.received === 0 && (
                          <div className="adm-empty">Sem recebimentos registrados neste mês.</div>
                        )}
                      </>
                    )}
                  </section>
                </div>
              )}

              {section === 'services' && (
                <>
                  <div className="lm-tabs">
                    <button
                      aria-pressed={catalogTab === 'services'}
                      onClick={() => setCatalogTab('services')}
                    >
                      Serviços
                    </button>
                    <button
                      aria-pressed={catalogTab === 'extras'}
                      onClick={() => setCatalogTab('extras')}
                    >
                      Adicionais
                    </button>
                  </div>
                  {catalogTab === 'services' ? (
                    <>
                      <div className="adm-catalog-toolbar">
                        <label className="adm-search">
                          <Search size={18} />
                          <input
                            type="search"
                            placeholder="Buscar serviço"
                            aria-label="Buscar serviço"
                            value={search}
                            onChange={(e) => setSearch(e.target.value)}
                          />
                        </label>
                        <button
                          className="adm-button primary"
                          onClick={() => {
                            setError('');
                            setEditService({
                              id: catalogId(),
                              name: '',
                              desc: '',
                              price: 0,
                              duration: 180,
                              category: 'natural',
                              active: true,
                            });
                          }}
                        >
                          <Plus size={18} />
                          Novo serviço
                        </button>
                      </div>

                      <div className="lm-list">
                        {data.services
                          .filter((s) => matches(search, s.name, '', s.category))
                          .map((s) => (
                            <button
                              className="lm-customer"
                              key={s.id}
                              onClick={() => {
                                setError('');
                                setEditService({ ...s });
                              }}
                            >
                              <span>
                                <strong>{s.name}</strong>
                                <small>
                                  {!s.active ? 'Pausado · ' : ''}
                                  {
                                    {
                                      natural: 'Bronze natural',
                                      cabine: 'Cabine',
                                      clareamento: 'Clareamento',
                                    }[s.category]
                                  }{' '}
                                  · {s.duration} min
                                </small>
                              </span>
                              <strong>{money(s.price)}</strong>
                              <Pencil size={17} />
                            </button>
                          ))}
                        {!data.services.some((s) => matches(search, s.name, '', s.category)) && (
                          <p className="adm-empty">Nenhum serviço encontrado.</p>
                        )}
                      </div>
                    </>
                  ) : (
                    <section className="adm-card">
                      <div className="adm-card-heading">
                        <h2>Adicionais</h2>
                        <button
                          className="adm-button primary"
                          onClick={() => {
                            setError('');
                            setEditAddon({ id: catalogId(), name: '', price: 0 });
                          }}
                        >
                          <Plus size={18} />
                          Novo adicional
                        </button>
                      </div>
                      <div className="adm-addons">
                        {data.addons.map((a) => (
                          <div key={a.id}>
                            <span>{a.name}</span>
                            <strong>{money(a.price)}</strong>
                            <button
                              className="adm-text-button"
                              onClick={() => {
                                setError('');
                                setEditAddon({ ...a });
                              }}
                            >
                              Editar
                            </button>
                          </div>
                        ))}
                      </div>
                    </section>
                  )}
                </>
              )}

              {section === 'settings' && (
                <div className="lm-tabs">
                  <button
                    aria-pressed={settingsTab === 'blocks'}
                    onClick={() => setSettingsTab('blocks')}
                  >
                    Bloqueios
                  </button>
                  <button
                    aria-pressed={settingsTab === 'hours'}
                    onClick={() => setSettingsTab('hours')}
                  >
                    Horários semanais
                  </button>
                </div>
              )}
              {section === 'settings' && settingsTab === 'hours' && (
                <BookingHoursEditor
                  hours={data.bookingHours}
                  busy={busy}
                  save={(hours) =>
                    run(() => saveBookingHours(hours), 'Horários públicos atualizados.')
                  }
                />
              )}

              {section === 'settings' && settingsTab === 'blocks' && (
                <div className="adm-settings-grid">
                  <section className="adm-card">
                    <div className="adm-card-heading">
                      <div>
                        <h2>Novo bloqueio</h2>
                      </div>
                    </div>
                    <form
                      className="adm-form"
                      onSubmit={(e) => {
                        e.preventDefault();
                        run(
                          () =>
                            addBlock({
                              date: blockDate,
                              time:
                                blockType === 'horario'
                                  ? blockClock
                                  : blockType === 'vaga-natural'
                                    ? blockSlot
                                    : blockType,
                              reason: blockReason,
                            }),
                          'Bloqueio aplicado.',
                          () => setBlockReason('')
                        );
                      }}
                    >
                      <Field label="Data">
                        <input
                          type="date"
                          required
                          value={blockDate}
                          onInput={(e) => setBlockDate(e.currentTarget.value)}
                        />
                      </Field>
                      <Field label="O que deseja bloquear?">
                        <select value={blockType} onChange={(e) => setBlockType(e.target.value)}>
                          <option value="dia">Dia inteiro</option>
                          <optgroup label="Cabine e clareamento">
                            <option value={periods[0]}>Manhã — das 08h às 12h</option>
                            <option value={periods[1]}>Tarde — das 15h às 20h</option>
                            <option value="horario">Uma hora a partir de um horário</option>
                          </optgroup>
                          <optgroup label="Bronze natural">
                            <option value="vaga-natural">Uma vaga específica</option>
                          </optgroup>
                        </select>
                      </Field>
                      {blockType === 'horario' && (
                        <Field label="Horário de início">
                          <input
                            type="time"
                            required
                            step={300}
                            value={blockClock}
                            onInput={(e) => setBlockClock(e.currentTarget.value)}
                          />
                        </Field>
                      )}
                      {blockType === 'vaga-natural' && (
                        <Field label="Vaga do bronze natural">
                          <select value={blockSlot} onChange={(e) => setBlockSlot(e.target.value)}>
                            {naturalTimes.map((slot) => (
                              <option key={slot} value={slot}>
                                {naturalSlotLabel(slot)}
                              </option>
                            ))}
                          </select>
                        </Field>
                      )}
                      <p className="adm-help">
                        {blockType === 'dia'
                          ? 'Todos os serviços ficarão indisponíveis nesta data.'
                          : blockType === 'vaga-natural'
                            ? 'Apenas esta reserva de bronze natural ficará indisponível.'
                            : 'Este bloqueio vale para cabine e clareamento.'}
                      </p>
                      <Field label="Motivo">
                        <input
                          required
                          maxLength={200}
                          value={blockReason}
                          onChange={(e) => setBlockReason(e.target.value)}
                          placeholder="Ex.: compromisso pessoal"
                        />
                      </Field>
                      <button disabled={busy} className="adm-button primary">
                        <Ban size={16} /> Aplicar bloqueio
                      </button>
                    </form>
                  </section>

                  <section className="adm-card">
                    <div className="adm-card-heading">
                      <h2>Horários bloqueados</h2>
                    </div>
                    <div className="adm-block-list">
                      <label className="adm-check">
                        <input
                          type="checkbox"
                          checked={pastBlocks}
                          onChange={(e) => setPastBlocks(e.target.checked)}
                        />
                        Incluir anteriores
                      </label>
                      {data.blocks
                        .filter((b) => pastBlocks || b.date >= todayISO())
                        .sort(
                          (a, b) =>
                            Number(b.date === blockDate) - Number(a.date === blockDate) ||
                            a.date.localeCompare(b.date)
                        )
                        .map((b) => (
                          <div key={b.id}>
                            <span>
                              <strong>
                                {dateLabel(b.date)} • {blockLabel(b.time)}
                              </strong>
                              <small>{b.reason}</small>
                            </span>
                            <button
                              disabled={busy}
                              className="adm-button"
                              onClick={() => {
                                if (
                                  window.confirm(
                                    'Liberar ' +
                                      blockLabel(b.time) +
                                      ' em ' +
                                      dateLabel(b.date) +
                                      '?'
                                  )
                                )
                                  void run(() => removeBlock(b.id), 'Bloqueio removido.');
                              }}
                            >
                              Liberar
                            </button>
                          </div>
                        ))}
                      {!data.blocks.some((b) => pastBlocks || b.date >= todayISO()) && (
                        <p>Nenhum bloqueio neste período.</p>
                      )}
                    </div>
                  </section>
                </div>
              )}
            </>
          )}
        </main>
      </div>

      {newBooking && data && (
        <NewBooking
          initialDate={['agenda', 'overview'].includes(section) ? day : todayISO()}
          client={newBooking}
          initialService={section === 'agenda' && view === 'free' ? availabilityService : undefined}
          initialTime={view === 'free' ? availabilityTime : undefined}
          services={data.services}
          addons={data.addons}
          busy={busy}
          close={() => {
            if (!busy) {
              setNewBooking(null);
              setError('');
            }
          }}
          save={(input) =>
            run(
              () => createBooking(input, true),
              'Agendamento criado.',
              () => {
                setNewBooking(null);
                switchSection('agenda');
                selectDay(input.date);
              }
            )
          }
        />
      )}

      {detail && original && (
        <Modal title="Agendamento" close={closeDetail}>
          <div className="lm-record">
            <div className="lm-identity">
              <span className="adm-avatar">{initial(original.name)}</span>
              <div>
                <strong>{original.name}</strong>
                <small>
                  {original.serviceName} · {money(original.amount)}
                </small>
              </div>
              {original.phone && (
                <a
                  aria-label="Abrir WhatsApp"
                  href={whatsapp(original.phone)}
                  target="_blank"
                  rel="noreferrer"
                >
                  <MessageCircle size={21} />
                </a>
              )}
            </div>
            <div className="lm-tabs">
              <button aria-pressed={detailTab === 'edit'} onClick={() => setDetailTab('edit')}>
                Editar
              </button>
              <button aria-pressed={detailTab === 'pay'} onClick={() => setDetailTab('pay')}>
                Pagamento
              </button>
              <button
                aria-pressed={detailTab === 'history'}
                onClick={() => setDetailTab('history')}
              >
                Histórico
              </button>
            </div>
            {pixStatus(original) && (
              <p className="lm-pix-info">
                {pixStatus(original)}
                {original.pixReportedAt && original.status === 'pendente' && ' no banco e registrar o sinal em Pagamento.'}
                {original.pixDeadline && '. Registrar um pagamento, confirmar ou remarcar interrompe o prazo.'}
              </p>
            )}
            {original.status === 'cancelado' && original.phone && (
              <div className="lm-cancel-link">
                <a className="adm-button full" target="_blank" rel="noreferrer"
                  href={whatsapp(original.phone) + '?text=' + encodeURIComponent(cancellationText(original))}>
                  <MessageCircle size={17} /> Avisar cancelamento no WhatsApp
                </a>
              </div>
            )}
            {changedElsewhere && (
              <p className="adm-form-error" role="alert">
                A reserva mudou em outro dispositivo. Feche e abra novamente para conferir.
              </p>
            )}
            {!dirty && detailTab !== 'history' && (
              original.status !== 'cancelado' || retainedPayments(original).length > 0
            ) && (
              <div className="lm-cancel-link">
                <button
                  className="adm-button full"
                  type="button"
                  disabled={busy || changedElsewhere}
                  onClick={() => setConfirm({ appointment: original, status: 'cancelado' })}
                >
                  {original.status === 'cancelado' ? (
                    <><Wallet size={17} /> Registrar devolução</>
                  ) : (
                    <><Ban size={17} /> Cancelar agendamento</>
                  )}
                </button>
              </div>
            )}
            {detailTab === 'edit' && (
              <form
                className="lm-edit"
                onSubmit={(e) => {
                  e.preventDefault();
                  if (
                    !dirty ||
                    busy ||
                    changedElsewhere ||
                    (active(detail.status) && timeChanged && !detailReady)
                  )
                    return;
                  if (
                    original.status !== detail.status &&
                    ['cancelado', 'concluido', 'faltou'].includes(detail.status)
                  ) {
                    setConfirm({ appointment: detail, status: detail.status });
                    return;
                  }
                  run(
                    () => updateBooking(detail),
                    'Agendamento atualizado.',
                    () => {
                      setDetail(null);
                      if (section === 'agenda' && timeChanged) {
                        selectDay(detail.date);
                        resetFilters();
                      }
                    }
                  );
                }}
              >
                <button
                  className="lm-reschedule"
                  type="button"
                  aria-expanded={reschedule}
                  disabled={!active(detail.status)}
                  onClick={() => setReschedule(!reschedule)}
                >
                  <CalendarClock size={21} />
                  <strong>
                    {dateLabel(detail.date)} · {naturalSlotLabel(detail.time) || 'Escolha uma vaga'}
                  </strong>
                  {active(detail.status) && (
                    <>
                      {reschedule ? 'Fechar' : 'Remarcar'} <ChevronDown size={16} />
                    </>
                  )}
                </button>
                {reschedule && active(detail.status) && (
                  <div className="lm-pick">
                    <Field label="Data do atendimento">
                      <input
                        type="date"
                        required
                        value={detail.date}
                        onChange={(e) => {
                          if (!e.target.value) return;
                          setDetailReady(false);
                          setDetail({
                            ...detail,
                            date: e.target.value,
                            time: e.target.value === original.date ? original.time : '',
                          });
                        }}
                      />
                    </Field>
                    <Availability
                      date={detail.date}
                      serviceId={detail.serviceId}
                      excludeId={detail.id}
                      value={detail.time}
                      revision={availabilityRevision}
                      onReady={setDetailReady}
                      onChange={(time) => setDetail({ ...detail, time })}
                    />
                    {timeChanged && (
                      <button
                        className="adm-text-button"
                        type="button"
                        onClick={() => {
                          setDetail({ ...detail, date: original.date, time: original.time });
                          setReschedule(false);
                        }}
                      >
                        Manter horário original
                      </button>
                    )}
                  </div>
                )}
                {timeChanged && active(detail.status) && !detailReady && !reschedule && (
                  <p className="adm-form-error">Abra Remarcar para escolher uma vaga livre.</p>
                )}
                <Field label="Situação">
                  <select
                    value={detail.status}
                    onChange={(e) =>
                      setDetail({
                        ...detail,
                        ...(!active(e.target.value)
                          ? { date: original.date, time: original.time }
                          : {}),
                        status: e.target.value as Status,
                      })
                    }
                  >
                    {Object.entries(labels).map(([k, v]) => (
                      <option key={k} value={k}>
                        {v}
                      </option>
                    ))}
                  </select>
                </Field>
                <div className="adm-form-grid">
                  <Field label="Nome da cliente">
                    <input
                      required
                      minLength={2}
                      maxLength={120}
                      value={detail.name}
                      onChange={(e) => setDetail({ ...detail, name: e.target.value })}
                    />
                  </Field>
                  <Field label="Telefone">
                    <input
                      type="tel"
                      value={detail.phone}
                      onChange={(e) => setDetail({ ...detail, phone: e.target.value })}
                    />
                  </Field>
                </div>
                {detail.addons?.length > 0 && (
                  <p>
                    Adicionais ·{' '}
                    {detail.addons
                      .map((id) => data?.addons.find((a) => a.id === id)?.name || id)
                      .join(', ')}
                  </p>
                )}
                <Field label="Observações">
                  <textarea
                    rows={2}
                    maxLength={1000}
                    value={detail.notes}
                    placeholder="Adicionar observação"
                    onChange={(e) => setDetail({ ...detail, notes: e.target.value })}
                  />
                </Field>
                <div className="lm-save">
                  {!dirty && !reschedule && ['pendente', 'confirmado'].includes(detail.status) ? (
                    <button
                      className="adm-button primary full"
                      disabled={busy || changedElsewhere}
                      type="button"
                      key="quick"
                      onClick={() => {
                        if (detail.status === 'pendente')
                          run(
                            () => updateBooking({ ...detail, status: 'confirmado' }),
                            'Agendamento confirmado.',
                            () => setDetail(null)
                          );
                        else setConfirm({ appointment: detail, status: 'concluido' });
                      }}
                    >
                      <Check size={18} />
                      {detail.status === 'pendente'
                        ? 'Confirmar agendamento'
                        : 'Concluir atendimento'}
                    </button>
                  ) : (
                    <button
                      key="save"
                      className="adm-button primary full"
                      disabled={
                        !dirty ||
                        busy ||
                        changedElsewhere ||
                        (active(detail.status) && timeChanged && !detailReady)
                      }
                    >
                      {busy ? 'Salvando…' : 'Salvar alterações'}
                    </button>
                  )}
                </div>
              </form>
            )}
            {detailTab === 'pay' && (
              <>
                {dirty && (
                  <p className="adm-form-error">Salve a edição antes de registrar um pagamento.</p>
                )}
                <section className="adm-payment-section" id="admin-payment">
                  <h3>
                    {dateLabel(original.date)} · {naturalSlotLabel(original.time)}
                  </h3>
                  <div className="adm-payment-summary">
                    <span>
                      Recebido <strong>{money(paid(detail))}</strong>
                    </span>
                    <span>
                      Saldo <strong>{money(active(detail.status) ? Math.max(0, detail.amount - paid(detail)) : 0)}</strong>
                    </span>
                  </div>
                  {active(detail.status) && paid(detail) < detail.amount && (
                    <form
                      onSubmit={(e) => {
                        e.preventDefault();
                        if (dirty || changedElsewhere) return;
                        run(
                          () =>
                            recordPayment(detail.id, {
                              amount: Number(payAmount),
                              date: payDate,
                              method: payMethod,
                            }),
                          'Pagamento registrado.',
                          () => setDetail(null)
                        );
                      }}
                    >
                      <div className="adm-form-grid">
                        <Field label="Valor recebido (R$)">
                          <input
                            required
                            inputMode="decimal"
                            type="number"
                            min="0.01"
                            step="0.01"
                            max={detail.amount - paid(detail)}
                            value={payAmount}
                            onChange={(e) => setPayAmount(e.target.value)}
                          />
                        </Field>
                        <Field label="Data do recebimento">
                          <input
                            type="date"
                            required
                            max={todayISO()}
                            value={payDate}
                            onInput={(e) => setPayDate(e.currentTarget.value)}
                          />
                        </Field>
                      </div>
                      <Field label="Forma de pagamento">
                        <select value={payMethod} onChange={(e) => setPayMethod(e.target.value)}>
                          {['Pix', 'Dinheiro', 'Cartão de débito', 'Cartão de crédito'].map((m) => (
                            <option key={m}>{m}</option>
                          ))}
                        </select>
                      </Field>
                      <button
                        disabled={busy || dirty || changedElsewhere}
                        className="adm-button primary full"
                      >
                        <Wallet size={16} /> Registrar recebimento
                      </button>
                    </form>
                  )}
                  {detail.payments.map((p) => (
                    <p className="adm-payment-line" key={p.id}>
                      {p.refundOf ? 'Devolução registrada' : p.method} · {dateLabel(p.date)}
                      <strong>{money(p.amount)}</strong>
                    </p>
                  ))}
                  {active(detail.status) && (
                    <p className="adm-help">
                      Concluir o atendimento não registra dinheiro automaticamente. Registre o
                      recebimento para atualizar o financeiro.
                    </p>
                  )}
                </section>
              </>
            )}
            {detailTab === 'history' && (
              <section className="adm-history">
                {!detail.history.length && <p>Sem alterações registradas.</p>}
                {detail.history
                  .slice()
                  .reverse()
                  .map((h, i) => (
                    <div key={i}>
                      <i />
                      <span>
                        {h.message}
                        <small>
                          {new Date(h.at).toLocaleString('pt-BR', {
                            timeZone: 'America/Fortaleza',
                          })}
                        </small>
                      </span>
                    </div>
                  ))}
              </section>
            )}
          </div>
        </Modal>
      )}

      {confirm?.status === 'cancelado' && original && (
        <Modal
          title={original.status === 'cancelado' ? 'Registrar devolução' : 'Cancelar agendamento?'}
          close={() => { if (!busy) setConfirm(null); }}
        >
          <Cancellation
            booking={confirm.appointment}
            refundOnly={original.status === 'cancelado'}
            busy={busy}
            stale={changedElsewhere}
            back={() => setConfirm(null)}
            save={(ids) => run(
              () => cancelBooking(confirm.appointment, ids),
              original.status === 'cancelado'
                ? 'Devolução registrada.'
                : ids.length
                  ? 'Agendamento cancelado e devolução registrada.'
                  : 'Vaga liberada. Consulte em Filtros → Cancelado.',
              () => {
                setConfirm(null);
                setDetail(null);
              }
            )}
          />
        </Modal>
      )}

      {confirm && confirm.status !== 'cancelado' && (
        <Modal
          title={confirm.status === 'faltou' ? 'Registrar falta?' : 'Concluir atendimento?'}
          close={() => {
            if (!busy) setConfirm(null);
          }}
        >
          <div className="adm-form">
            <p>
              {confirm.appointment.name} • {confirm.appointment.serviceName} •{' '}
              {dateLabel(confirm.appointment.date)} • {naturalSlotLabel(confirm.appointment.time)}
            </p>
            <p className="adm-help">
              {confirm.status !== 'concluido'
                ? 'O horário ficará sujeito à disponibilidade da agenda. O histórico e os pagamentos já recebidos serão mantidos.'
                : 'O atendimento será contado como concluído. Os pagamentos continuam sendo registrados separadamente.'}
            </p>
            <div className="adm-actions">
              <button className="adm-button" disabled={busy} onClick={() => setConfirm(null)}>
                Voltar
              </button>
              <button
                disabled={busy || changedElsewhere}
                className="adm-button primary"
                onClick={() =>
                  run(
                    () =>
                      updateBooking({
                        ...confirm.appointment,
                        status: confirm.status,
                      }),
                    'Situação atualizada.',
                    () => {
                      setConfirm(null);
                      setDetail(null);
                      if (section === 'agenda' && timeChanged) {
                        selectDay(confirm.appointment.date);
                        resetFilters();
                      }
                    }
                  )
                }
              >
                Confirmar
              </button>
            </div>
          </div>
        </Modal>
      )}

      {editService && (
        <Modal
          title={
            data?.services.some((s) => s.id === editService.id) ? 'Editar serviço' : 'Novo serviço'
          }
          close={() => {
            if (!busy) setEditService(null);
          }}
        >
          <form
            className="adm-form"
            onSubmit={(e) => {
              e.preventDefault();
              run(
                () => saveService(editService),
                'Serviço salvo no catálogo.',
                () => setEditService(null)
              );
            }}
          >
            <Field label="Categoria">
              <select
                value={editService.category}
                disabled={data?.services.some((s) => s.id === editService.id)}
                onChange={(e) =>
                  setEditService({
                    ...editService,
                    category: e.target.value as Service['category'],
                    duration: e.target.value === 'natural' ? 180 : 45,
                  })
                }
              >
                <option value="natural">Bronze natural</option>
                <option value="cabine">Bronze em cabine</option>
                <option value="clareamento">Clareamento</option>
              </select>
            </Field>

            <p className="adm-help">
              As alterações valem para novas reservas. Agendamentos anteriores mantêm o preço e a
              duração registrados.
            </p>
            <Field label="Nome">
              <input
                required
                value={editService.name}
                minLength={2}
                maxLength={120}
                onChange={(e) => setEditService({ ...editService, name: e.target.value })}
              />
            </Field>
            <Field label="Descrição">
              <textarea
                required
                value={editService.desc}
                onChange={(e) => setEditService({ ...editService, desc: e.target.value })}
              />
            </Field>
            <div className="adm-form-grid">
              <Field label="Preço (R$)">
                <input
                  required
                  inputMode="decimal"
                  type="number"
                  step="0.01"
                  min="0"
                  defaultValue={editService.price}
                  onChange={(e) =>
                    setEditService({ ...editService, price: Number(e.target.value) })
                  }
                />
              </Field>
              <Field label="Duração (minutos)">
                <input
                  required
                  disabled={editService.category === 'natural'}
                  inputMode="decimal"
                  type="number"
                  min="15"
                  max="240"
                  key={editService.category}
                  defaultValue={editService.duration}
                  onChange={(e) =>
                    setEditService({ ...editService, duration: Number(e.target.value) })
                  }
                />
              </Field>
            </div>
            <label className="adm-check">
              <input
                type="checkbox"
                checked={editService.active}
                onChange={(e) => setEditService({ ...editService, active: e.target.checked })}
              />
              Disponível para novas reservas
            </label>
            <button disabled={busy} className="adm-button primary">
              Salvar serviço
            </button>
          </form>
        </Modal>
      )}

      {editAddon && (
        <Modal
          title={
            data?.addons.some((a) => a.id === editAddon.id) ? 'Editar adicional' : 'Novo adicional'
          }
          close={() => {
            if (!busy) setEditAddon(null);
          }}
        >
          <form
            className="adm-form"
            onSubmit={(e) => {
              e.preventDefault();
              run(
                () => saveAddon(editAddon),
                'Adicional salvo no catálogo.',
                () => setEditAddon(null)
              );
            }}
          >
            <Field label="Nome">
              <input
                required
                value={editAddon.name}
                minLength={2}
                maxLength={120}
                onChange={(e) => setEditAddon({ ...editAddon, name: e.target.value })}
              />
            </Field>
            <Field label="Preço (R$)">
              <input
                required
                inputMode="decimal"
                type="number"
                min="0"
                step="0.01"
                defaultValue={editAddon.price}
                onChange={(e) => setEditAddon({ ...editAddon, price: Number(e.target.value) })}
              />
            </Field>
            <button disabled={busy} className="adm-button primary">
              Salvar adicional
            </button>
          </form>
        </Modal>
      )}
    </div>
  );
}

function BookingHoursEditor({
  hours,
  busy,
  save,
}: {
  hours: BookingHours;
  busy: boolean;
  save: (hours: BookingHours) => void;
}) {
  const [draft, setDraft] = useState<BookingHours>({ ...hours, natural: [...naturalTimes] });
  const [pending, setPending] = useState<
    Record<'cabine' | 'clareamento' | 'cabineSaturday' | 'cabineSunday', string>
  >({
    cabineSaturday: '',
    cabineSunday: '',
    cabine: '',
    clareamento: '',
  });
  // Polling returns a fresh object every 30 seconds. Never discard an unsaved schedule.
  const [baseline, setBaseline] = useState(hours);
  const changed =
    JSON.stringify({ ...baseline, natural: [...naturalTimes] }) !== JSON.stringify(draft);
  const stale = JSON.stringify(baseline) !== JSON.stringify(hours);
  useEffect(() => {
    if (
      stale &&
      (!changed ||
        JSON.stringify({ ...hours, natural: [...naturalTimes] }) === JSON.stringify(draft))
    ) {
      setBaseline(hours);
      setDraft({ ...hours, natural: [...naturalTimes] });
    }
  }, [hours, stale, changed, draft]);
  const [group, setGroup] = useState('cabine');
  const groups: ['cabine' | 'clareamento' | 'cabineSaturday' | 'cabineSunday', string, string][] = [
    ['cabine', 'Cabine — dias de semana', 'Horários de segunda a sexta'],
    ['cabineSaturday', 'Cabine — sábado', 'Horários de sábado'],
    ['cabineSunday', 'Cabine — domingo', 'Horários de domingo'],
    ['clareamento', 'Clareamento', '08h às 20h30'],
  ];
  function validTime(
    key: 'cabine' | 'clareamento' | 'cabineSaturday' | 'cabineSunday',
    value: string
  ) {
    if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(value)) return false;
    const minute = Number(value.slice(0, 2)) * 60 + Number(value.slice(3, 5));
    return minute % 5 === 0 && minute >= 480 && minute <= 1230;
  }
  function add(key: 'cabine' | 'clareamento' | 'cabineSaturday' | 'cabineSunday') {
    const value = pending[key];
    if (!validTime(key, value) || (draft[key] || defaultBookingHours[key] || []).includes(value))
      return;
    setDraft({
      ...draft,
      [key]: [...(draft[key] || defaultBookingHours[key] || []), value].sort(),
    });
    setPending({ ...pending, [key]: '' });
  }
  return (
    <section className="adm-card lm-hours">
      <div className="adm-card-heading">
        <div>
          <h2>Funcionamento semanal</h2>
          <p>Bronze natural: 14 reservas fixas por dia, sem escolha de horário.</p>
        </div>
      </div>
      <div className="adm-form">
        <h3>Dias de funcionamento</h3>

        <div className="adm-hour-chips">
          {[
            'Domingo',
            'Segunda-feira',
            'Terça-feira',
            'Quarta-feira',
            'Quinta-feira',
            'Sexta-feira',
            'Sábado',
          ].map((label, day) => (
            <label key={day} className="adm-hour-chip">
              <input
                type="checkbox"
                checked={(draft.openDays || [0, 2, 3, 4, 5, 6]).includes(day)}
                onChange={(e) => {
                  const days = draft.openDays || [0, 2, 3, 4, 5, 6];
                  setDraft({
                    ...draft,
                    openDays: e.target.checked
                      ? [...days, day].sort()
                      : days.filter((d) => d !== day),
                  });
                }}
              />
              {label}
            </label>
          ))}
        </div>
      </div>
      <div className="adm-settings-hours">
        <Field label="Editar horários de">
          <select value={group} onChange={(e) => setGroup(e.target.value)}>
            {groups.map(([k, label]) => (
              <option key={k} value={k}>
                {label}
              </option>
            ))}
          </select>
        </Field>
        {groups
          .filter(([key]) => key === group)
          .map(([key, label, range]) => (
            <section key={key}>
              <div>
                <small>{range} · Toque em um horário para remover.</small>
              </div>
              <div className="adm-hour-chips">
                {(draft[key] || defaultBookingHours[key] || []).map((t) => (
                  <button
                    type="button"
                    className="adm-hour-chip"
                    key={t}
                    onClick={() =>
                      setDraft({
                        ...draft,
                        [key]: (draft[key] || defaultBookingHours[key] || []).filter(
                          (x) => x !== t
                        ),
                      })
                    }
                    aria-label={`Remover ${t} de ${label}`}
                  >
                    {t}
                    <X size={13} />
                  </button>
                ))}
              </div>
              <div className="adm-hour-add">
                <Field label={`Adicionar horário (${label})`}>
                  <input
                    type="time"
                    step={300}
                    min="08:00"
                    max="20:30"
                    value={pending[key]}
                    onInput={(e) => setPending({ ...pending, [key]: e.currentTarget.value })}
                  />
                </Field>
                <button
                  type="button"
                  className="adm-button"
                  onClick={() => add(key)}
                  disabled={
                    !validTime(key, pending[key]) ||
                    (draft[key] || defaultBookingHours[key] || []).includes(pending[key])
                  }
                >
                  Adicionar
                </button>
              </div>
            </section>
          ))}
      </div>
      <div className="adm-form">
        {changed && stale && (
          <p className="adm-form-error">
            Os horários foram alterados em outro dispositivo. Recarregue os horários antes de
            editar.
          </p>
        )}
        {changed && (
          <button
            type="button"
            className="adm-button"
            onClick={() => {
              setBaseline(hours);
              setDraft({ ...hours, natural: [...naturalTimes] });
            }}
          >
            {stale ? 'Recarregar horários' : 'Desfazer alterações'}
          </button>
        )}
        <button
          type="button"
          disabled={busy || !changed || stale}
          className="adm-button primary"
          onClick={() => save(draft)}
        >
          Salvar disponibilidade
        </button>
      </div>
    </section>
  );
}

function NewBooking({
  client,
  initialDate,
  initialService,
  initialTime,
  services,
  addons,
  busy,
  close,
  save,
}: {
  client: Pick<BookingInput, 'name' | 'phone'>;
  initialDate: string;
  initialService?: string;
  initialTime?: string;
  services: Service[];
  addons: Addon[];
  busy: boolean;
  close: () => void;
  save: (input: BookingInput) => void;
}) {
  const [input, setInput] = useState<BookingInput>({
    ...client,
    serviceId: initialService || services.find((s) => s.active)?.id || '',
    date: initialDate,
    time: initialTime || '',
    notes: '',
    addons: [] as string[],
  });
  const service = services.find((s) => s.id === input.serviceId);
  const [slotReady, setSlotReady] = useState(false);
  const total =
    (service?.price || 0) +
    addons.filter((a) => input.addons.includes(a.id)).reduce((v, a) => v + a.price, 0);
  return (
    <Modal
      title="Novo agendamento"
      close={() => {
        const edited =
          input.name !== client.name ||
          input.phone !== client.phone ||
          input.notes ||
          input.addons.length > 0;
        if (!edited || window.confirm('Descartar este novo agendamento?')) close();
      }}
    >
      <form
        className="adm-form"
        onSubmit={(e) => {
          e.preventDefault();
          if (service && slotReady && !busy) save(input);
        }}
      >
        <div className="adm-form-grid">
          <Field label="Nome da cliente">
            <input
              required
              minLength={2}
              maxLength={120}
              placeholder="Nome completo"
              value={input.name}
              onChange={(e) => setInput({ ...input, name: e.target.value })}
            />
          </Field>
          <Field label="Telefone com DDD">
            <input
              type="tel"
              placeholder="(88) 99999-9999"
              value={input.phone}
              onChange={(e) => setInput({ ...input, phone: e.target.value })}
            />
          </Field>
        </div>
        <Field label="Serviço">
          <select
            required
            value={input.serviceId}
            onChange={(e) => {
              const s = services.find((s) => s.id === e.target.value)!;
              setInput({
                ...input,
                serviceId: s.id,
                time: '',
              });
            }}
          >
            {services
              .filter((s) => s.active)
              .map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name} — {money(s.price)}
                </option>
              ))}
          </select>
        </Field>
        <div className="adm-form-grid">
          <Field label="Data">
            <input
              type="date"
              required
              value={input.date}
              onChange={(e) => setInput({ ...input, date: e.target.value, time: '' })}
            />
          </Field>
        </div>
        <Availability
          date={input.date}
          serviceId={input.serviceId}
          value={input.time}
          onChange={(time) => setInput({ ...input, time })}
          onReady={setSlotReady}
        />
        <details className="lm-optional">
          <summary>
            Observações e adicionais {input.addons.length > 0 && '(' + input.addons.length + ')'}
            <ChevronDown size={17} />
          </summary>
          <Field label="Observações">
            <textarea
              maxLength={1000}
              value={input.notes}
              onChange={(e) => setInput({ ...input, notes: e.target.value })}
              placeholder="Preferências ou detalhes do atendimento"
            />
          </Field>
          <fieldset className="adm-addon-checks">
            <legend>Adicionais</legend>
            {addons.map((a) => (
              <label className="adm-check" key={a.id}>
                <input
                  type="checkbox"
                  checked={input.addons.includes(a.id)}
                  onChange={(e) =>
                    setInput({
                      ...input,
                      addons: e.target.checked
                        ? [...input.addons, a.id]
                        : input.addons.filter((x) => x !== a.id),
                    })
                  }
                />
                {a.name} <span>{money(a.price)}</span>
              </label>
            ))}
          </fieldset>
        </details>
        <div className="adm-new-total">
          <span>Valor do atendimento</span>
          <strong>{money(total)}</strong>
        </div>

        <div className="lm-save">
          <button disabled={busy || !service || !slotReady} className="adm-button primary full">
            {busy ? 'Salvando…' : 'Criar agendamento'}
            <Check size={17} />
          </button>
        </div>
      </form>
    </Modal>
  );
}

function MiniCalendar({
  month,
  day,
  rows,
  onDay,
  onShift,
}: {
  month: string;
  day: string;
  rows: Appointment[];
  onDay: (d: string) => void;
  onShift: (n: number) => void;
}) {
  const start = new Date(month + '-01T12:00:00');
  const count = new Date(start.getFullYear(), start.getMonth() + 1, 0).getDate();
  return (
    <div className="adm-calendar">
      <div className="adm-calendar-title">
        <button aria-label="Mês anterior da agenda" onClick={() => onShift(-1)}>
          <ChevronLeft size={16} />
        </button>
        <strong>{monthName(month)}</strong>
        <button aria-label="Próximo mês da agenda" onClick={() => onShift(1)}>
          <ChevronRight size={16} />
        </button>
      </div>
      <div className="adm-calendar-grid">
        {['D', 'S', 'T', 'Q', 'Q', 'S', 'S'].map((s, i) => (
          <span key={'w' + i}>{s}</span>
        ))}
        {Array.from({ length: start.getDay() }, (_, i) => (
          <span key={'blank' + i} />
        ))}
        {Array.from({ length: count }, (_, i) => {
          const d = month + '-' + String(i + 1).padStart(2, '0');
          const has = rows.some((a) => a.date === d && active(a.status));
          return (
            <button
              key={d}
              aria-label={dateLabel(d)}
              className={
                (day === d ? 'selected ' : '') +
                (d === todayISO() ? 'today ' : '') +
                (has ? 'has-booking' : '')
              }
              onClick={() => onDay(d)}
            >
              {i + 1}
              {has && <i />}
            </button>
          );
        })}
      </div>
    </div>
  );
}

function RevenueChart({ rows, month }: { rows: Appointment[]; month: string }) {
  const count = new Date(Number(month.slice(0, 4)), Number(month.slice(5)), 0).getDate();
  const receipts = rows.flatMap(retainedPayments);
  const data = Array.from({ length: count }, (_, i) => {
    const dayNum = i + 1;
    const dateStr = `${month}-${String(dayNum).padStart(2, '0')}`;
    const amount = receipts.reduce((sum, p) => sum + (p.date === dateStr ? p.amount : 0), 0);
    return {
      day: dayNum,
      date: dateStr,
      amount,
    };
  });

  const total = data.reduce((sum, d) => sum + d.amount, 0);

  return (
    <div className="adm-chart-body">
      <div className="adm-chart-meta">
        <span>Total recebido em {monthName(month)}</span>
        <strong>{money(total)}</strong>
      </div>
      {total === 0 ? (
        <div className="adm-chart-empty">
          <p>Nenhum recebimento registrado neste mês.</p>
        </div>
      ) : (
        <div className="adm-recharts-wrap">
          <ResponsiveContainer width="100%" height={210}>
            <AreaChart data={data} margin={{ top: 10, right: 10, left: -18, bottom: 0 }}>
              <defs>
                <linearGradient id="adm-chart-gradient" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#b57949" stopOpacity={0.35} />
                  <stop offset="95%" stopColor="#b57949" stopOpacity={0.02} />
                </linearGradient>
              </defs>
              <CartesianGrid strokeDasharray="3 3" stroke="#eee8e2" vertical={false} />
              <XAxis
                dataKey="day"
                tick={{ fill: '#9b938a', fontSize: 10 }}
                tickLine={false}
                axisLine={{ stroke: '#eee8e2' }}
                interval="preserveStartEnd"
              />
              <YAxis
                tick={{ fill: '#9b938a', fontSize: 10 }}
                tickLine={false}
                axisLine={false}
                tickFormatter={(v) => (v === 0 ? '0' : `R$ ${v}`)}
              />
              <Tooltip
                content={({ active, payload }) => {
                  if (active && payload && payload.length) {
                    const item = payload[0].payload;
                    return (
                      <div className="adm-chart-tooltip">
                        <span className="adm-tooltip-date">{dateLabel(item.date)}</span>
                        <strong className="adm-tooltip-val">{money(item.amount)}</strong>
                      </div>
                    );
                  }
                  return null;
                }}
              />
              <Area
                type="monotone"
                dataKey="amount"
                stroke="#ae7549"
                strokeWidth={2.5}
                fillOpacity={1}
                fill="url(#adm-chart-gradient)"
              />
            </AreaChart>
          </ResponsiveContainer>
        </div>
      )}
    </div>
  );
}
