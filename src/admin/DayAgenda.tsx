import { useState } from 'react';
import {
  CalendarDays,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Download,
  Search,
  SlidersHorizontal,
  Sun,
  Sunset,
  Sunrise,
  X,
} from 'lucide-react';
import {
  active,
  dateLabel,
  labels,
  money,
  naturalSlotLabel,
  paid,
  todayISO,
  type Appointment,
} from './domain';
import { appointmentGroups, dailyTotals, moveDay, pixStatus, weekOf } from './agenda';

export function Week({
  day,
  rows,
  select,
}: {
  day: string;
  rows: Appointment[];
  select: (date: string) => void;
}) {
  const today = todayISO();
  const booked = new Set(rows.filter((a) => active(a.status)).map((a) => a.date));
  const date = new Date(day + 'T12:00:00');
  return (
    <section className="lm-week" aria-label="Escolher dia">
      <div className="lm-week-nav">
        <label>
          {date.toLocaleString('pt-BR', { month: 'long' })} <span>{day.slice(0, 4)}</span>
          <ChevronDown size={17} />
          <input
            type="date"
            aria-label="Dia da agenda"
            value={day}
            onClick={(e) => {
              try {
                e.currentTarget.showPicker?.();
              } catch {
                /* Native input remains available. */
              }
            }}
            onChange={(e) => {
              if (e.target.value) select(e.target.value);
            }}
          />
        </label>
        <button className="lm-today" onClick={() => select(today)}>
          Hoje
        </button>
        <button aria-label="Semana anterior" onClick={() => select(moveDay(day, -7))}>
          <ChevronLeft />
        </button>
        <button aria-label="Próxima semana" onClick={() => select(moveDay(day, 7))}>
          <ChevronRight />
        </button>
      </div>
      <div className="lm-week-days">
        {weekOf(day).map((d, i) => (
          <button
            key={d}
            aria-pressed={day === d}
            aria-current={d === today ? 'date' : undefined}
            aria-label={dateLabel(d) + (booked.has(d) ? ', com atendimento' : '')}
            onClick={() => select(d)}
          >
            <span>{['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'][i]}</span>
            <strong>{d.slice(-2)}</strong>
            <i className={booked.has(d) ? 'booked' : ''} />
          </button>
        ))}
      </div>
    </section>
  );
}

export function DaySummary({ rows, day }: { rows: Appointment[]; day: string }) {
  const totals = dailyTotals(rows, day);
  return (
    <dl className="lm-summary">
      <div>
        <dt>Atendimentos</dt>
        <dd>{totals.booked}</dd>
      </div>
      <div>
        <dt>A confirmar</dt>
        <dd>{totals.pending}</dd>
      </div>
      <div>
        <dt>Recebido na data</dt>
        <dd>{money(totals.received)}</dd>
      </div>
      <div>
        <dt>Saldo dos atendimentos</dt>
        <dd>{money(totals.balance)}</dd>
      </div>
    </dl>
  );
}

export function AgendaFilters({
  status,
  setStatus,
  search,
  setSearch,
  balanceOnly,
  setBalanceOnly,
  onlyDay,
  setOnlyDay,
  exportCSV,
}: {
  status: string;
  setStatus: (v: string) => void;
  search: string;
  setSearch: (v: string) => void;
  balanceOnly: boolean;
  setBalanceOnly: (v: boolean) => void;
  onlyDay: boolean;
  setOnlyDay: (v: boolean) => void;
  exportCSV: () => void;
}) {
  const [show, setShow] = useState(false);
  const filtering = status !== 'todos' || balanceOnly || !onlyDay;
  return (
    <>
      <div className="lm-search-row">
        <label>
          <Search size={19} />
          <input
            type="search"
            aria-label="Buscar agendamentos"
            placeholder="Cliente, telefone ou serviço"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </label>
        <button
          aria-label="Filtros da agenda"
          aria-expanded={show}
          className={show || filtering ? 'on' : ''}
          onClick={() => setShow(!show)}
        >
          <SlidersHorizontal size={19} />
          <span>Filtros</span>
        </button>
      </div>
      {show && (
        <div className="lm-options">
          <label className="adm-field">
            <span>Período</span>
            <select
              value={onlyDay ? 'day' : 'month'}
              onChange={(e) => setOnlyDay(e.target.value === 'day')}
            >
              <option value="day">Só o dia</option>
              <option value="month">Mês inteiro</option>
            </select>
          </label>
          <label className="adm-field">
            <span>Situação</span>
            <select
              aria-label="Situação"
              value={status}
              onChange={(e) => {
                setStatus(e.target.value);
                if (!active(e.target.value)) setBalanceOnly(false);
              }}
            >
              <option value="todos">Sem cancelados</option>
              {Object.entries(labels).map(([k, v]) => (
                <option key={k} value={k}>
                  {v}
                </option>
              ))}
            </select>
          </label>
          <label className="adm-check">
            <input
              type="checkbox"
              checked={balanceOnly}
              disabled={!active(status)}
              onChange={(e) => setBalanceOnly(e.target.checked)}
            />
            Saldo pendente
          </label>
          <button className="adm-button" onClick={exportCSV}>
            <Download size={16} />
            Exportar CSV
          </button>
          <button className="adm-button primary" onClick={() => setShow(false)}>
            Ver resultados
          </button>
        </div>
      )}
      {filtering && (
        <button
          className="lm-filter-reset"
          onClick={() => {
            setStatus('todos');
            setOnlyDay(true);
            setBalanceOnly(false);
          }}
        >
          {[
            !onlyDay && 'Mês inteiro',
            status !== 'todos' && labels[status as keyof typeof labels],
            balanceOnly && 'Saldo pendente',
          ]
            .filter(Boolean)
            .join(' · ')}{' '}
          <X size={15} />
        </button>
      )}
    </>
  );
}

export function BookingList({
  list,
  byDay,
  open,
  create,
  reset,
}: {
  list: Appointment[];
  byDay: boolean;
  open: (a: Appointment) => void;
  create: () => void;
  reset?: () => void;
}) {
  if (!list.length)
    return (
      <div className="adm-empty lm-blank">
        <CalendarDays size={28} />
        <h3>{reset ? 'Nenhum resultado' : 'Sem agendamentos neste dia'}</h3>
        <button className="adm-button" onClick={reset || create}>
          {reset ? 'Limpar busca e filtros' : 'Novo agendamento'}
        </button>
      </div>
    );
  return (
    <div className="lm-groups">
      {appointmentGroups(list, byDay).map(([title, bookings]) => {
        const Icon = !byDay
          ? CalendarDays
          : title === 'Bronze natural'
            ? Sun
            : title === 'Manhã'
              ? Sunrise
              : Sunset;
        return (
          <section key={title}>
            <h3>
              <Icon size={18} />
              {byDay ? title : dateLabel(title)} <span>{bookings.length}</span>
            </h3>
            <div className="lm-list">
              {bookings.map((a) => (
                <button
                  className="lm-booking"
                  key={a.id}
                  onClick={() => open(a)}
                  aria-label={`Editar ${a.name}, ${a.time}, ${a.serviceName}, ${labels[a.status]}`}
                >
                  <span className="lm-time">
                    {a.category === 'natural' ? naturalSlotLabel(a.time) : a.time}
                  </span>
                  <span className="lm-person">
                    <strong>{a.name}</strong>
                    <small>{a.serviceName}</small>
                    {pixStatus(a) && <small className="lm-pix-status">{pixStatus(a)}</small>}
                    {a.serviceId === 'duplo' &&
                      Number(a.time.slice(0, 2)) >= 12 &&
                      active(a.status) && (
                        <small className="adm-rule-warning">Remarcar para a manhã</small>
                      )}
                  </span>
                  <span className="lm-row-price">
                    {money(a.amount)}
                    <small>
                      {paid(a) >= a.amount
                        ? 'Pago'
                        : active(a.status)
                          ? 'Falta ' + money(a.amount - paid(a))
                          : ''}
                    </small>
                  </span>
                  <span className={'adm-badge ' + a.status}>
                    <i />
                    {labels[a.status]}
                  </span>
                  <ChevronRight size={16} aria-hidden />
                </button>
              ))}
            </div>
          </section>
        );
      })}
    </div>
  );
}
