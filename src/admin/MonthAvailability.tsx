import { useEffect, useState } from "react";
import { CalendarDays, RefreshCw } from "lucide-react";
import { adminAvailableTimes } from "./store";
import { todayISO, dateLabel } from "./domain";
import type { Data } from "./store";
import { monthDays, queryMonth } from "./month-availability";
import type { DayAvailability } from "./month-availability";

const statuses = {
  past: "Passou",
  closed: "Fechado",
  blocked: "Bloqueado",
  loading: "Consultando…",
  error: "Falha na consulta",
  full: "Esgotado",
  low: "Quase cheio",
  free: "Disponível",
};
const filters = [
  ["all", "Todos"],
  ["free", "Com vagas"],
  ["low", "Quase cheios"],
  ["full", "Esgotados"],
] as const;
export function MonthAvailability({
  data,
  month,
  selected,
  serviceId,
  onService,
  onDay,
}: {
  data: Data;
  month: string;
  selected: string;
  serviceId: string;
  onService: (id: string) => void;
  onDay: (date: string) => void;
}) {
  const services = data.services.filter((s) => s.active);
  const service = services.find((s) => s.id === serviceId) || services[0];
  useEffect(() => {
    if (service && service.id !== serviceId) onService(service.id);
  }, [service?.id, serviceId]);
  const [filter, setFilter] = useState<string>("all");
  const [retry, setRetry] = useState(0);
  const [state, setState] = useState<{ key: string; days: DayAvailability[] }>({
    key: "",
    days: [],
  });
  const today = todayISO();
  // Stable across routine refreshes; invalidate only when availability inputs change.
  const revision = JSON.stringify([
    data.appointments.map((a) => [a.id, a.date, a.time, a.category, a.duration, a.status]),
    data.blocks,
    data.bookingHours,
    service,
  ]);
  const key = [month, service?.id, today, revision, retry].join("|");
  useEffect(() => {
    if (!service) return;
    let cancelled = false;
    const days = monthDays(month, service, data.bookingHours, data.blocks, today);
    setState({ key, days });
    void queryMonth(
      days,
      (date) => adminAvailableTimes(date, service.id),
      (result) =>
        setState((previous) =>
          previous.key === key
            ? { key, days: previous.days.map((d) => (d.date === result.date ? result : d)) }
            : previous,
        ),
      () => cancelled,
    );
    return () => {
      cancelled = true;
    };
  }, [key]);
  if (!service)
    return (
      <section className="adm-card adm-month">
        <h2>Disponibilidade do mês</h2>
        <p>Cadastre um serviço ativo para consultar.</p>
      </section>
    );
  const days =
    state.key === key
      ? state.days
      : monthDays(month, service, data.bookingHours, data.blocks, today);
  const loading = days.some((d) => d.status === "loading");
  const errors = days.some((d) => d.status === "error");
  const visible = days.filter(
    (d) =>
      (filter === "all" && d.status !== "past") ||
      (filter === "free" && (d.status === "free" || d.status === "low")) ||
      d.status === filter,
  );
  const firstWeekday = new Date((visible[0]?.date || month + "-01") + "T12:00:00").getDay();
  return (
    <section className="adm-card adm-month" aria-labelledby="adm-month-title">
      <div className="adm-month-heading">
        <div>
          <h2 id="adm-month-title">
            <CalendarDays size={20} aria-hidden="true" />
            Vagas do mês
          </h2>
        </div>
        <button
          type="button"
          aria-label="Atualizar disponibilidade"
          className="adm-button"
          disabled={loading}
          onClick={() => setRetry((r) => r + 1)}
        >
          <RefreshCw size={16} aria-hidden="true" />
        </button>
      </div>
      <label className="adm-field adm-month-service" htmlFor="adm-month-service">
        <span>Consultar serviço</span>
        <select
          id="adm-month-service"
          aria-label="Consultar serviço"
          value={service.id}
          onChange={(e) => onService(e.target.value)}
        >
          {services.map((s) => (
            <option key={s.id} value={s.id}>
              {s.name}
            </option>
          ))}
        </select>
      </label>
      <div className="adm-month-filters" role="group" aria-label="Filtrar disponibilidade">
        {filters.map(([id, label]) => (
          <button type="button" key={id} aria-pressed={filter === id} onClick={() => setFilter(id)}>
            {label}
            <strong>
              {
                days.filter((d) =>
                  id === "all"
                    ? d.status !== "past"
                    : id === "free"
                      ? d.status === "free" || d.status === "low"
                      : d.status === id,
                ).length
              }
            </strong>
          </button>
        ))}
      </div>
      <div className="adm-month-feedback" role="status">
        {loading
          ? "Consultando vagas…"
          : errors
            ? "Falha em alguns dias. Toque em atualizar para tentar de novo."
            : service.category === "natural"
              ? "Quase cheio = 1 ou 2 reservas livres."
              : "Quase cheio = 1 ou 2 horários de início livres."}
      </div>
      <div className={"adm-month-grid " + (filter === "all" ? "calendar" : "filtered")}>
        {filter === "all" && (
          <>
            {["Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"].map((d) => (
              <span className="adm-month-weekday" key={d}>
                {d}
              </span>
            ))}
            {Array.from({ length: firstWeekday }, (_, i) => (
              <span className="adm-month-spacer" key={"empty" + i} />
            ))}
          </>
        )}
        {visible.map((d) => (
          <button
            type="button"
            key={d.date}
            disabled={d.status === "loading" || d.status === "past"}
            className={"adm-month-day " + d.status + (selected === d.date ? " selected" : "")}
            aria-pressed={selected === d.date}
            aria-label={`${dateLabel(d.date)}: ${statuses[d.status]}${d.count !== undefined ? `, ${d.count} opções livres` : ""}. Ver vagas`}
            onClick={() => onDay(d.date)}
          >
            <time dateTime={d.date}>
              {new Date(d.date + "T12:00:00").toLocaleDateString("pt-BR", {
                day: "2-digit",
                month: "short",
              })}
            </time>
            <span>{statuses[d.status]}</span>
            {d.count !== undefined && (
              <strong>
                {d.count}{" "}
                {service.category === "natural"
                  ? d.count === 1
                    ? "reserva livre"
                    : "reservas livres"
                  : d.count === 1
                    ? "horário livre"
                    : "horários livres"}
              </strong>
            )}
          </button>
        ))}
      </div>
      {!visible.length && (
        <p className="adm-month-empty">
          {loading ? "Aguarde a consulta dos dias." : "Não há datas futuras neste filtro."}
        </p>
      )}
    </section>
  );
}
