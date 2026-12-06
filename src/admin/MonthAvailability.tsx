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
  ["free", "Com disponibilidade"],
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
      filter === "all" ||
      (filter === "free" && (d.status === "free" || d.status === "low")) ||
      d.status === filter,
  );
  const firstWeekday = new Date(month + "-01T12:00:00").getDay();
  return (
    <section className="adm-card adm-month" aria-labelledby="adm-month-title">
      <div className="adm-month-heading">
        <div>
          <h2 id="adm-month-title">
            <CalendarDays size={20} aria-hidden="true" />
            Disponibilidade do mês
          </h2>
          <p>Veja quais dias ainda aceitam o serviço escolhido.</p>
        </div>
        <button
          type="button"
          className="adm-button"
          disabled={loading}
          onClick={() => setRetry((r) => r + 1)}
        >
          <RefreshCw size={16} aria-hidden="true" />
          Atualizar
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
                    ? !["past", "closed", "blocked", "loading", "error"].includes(d.status)
                    : id === "free"
                      ? d.status === "free" || d.status === "low"
                      : d.status === id,
                ).length
              }
            </strong>
          </button>
        ))}
      </div>
      <p className="adm-month-note">
        {service.category === "natural"
          ? "Cada reserva livre atende 1 pessoa."
          : "A contagem mostra horários de início possíveis, não a quantidade de clientes que cabem no dia."}{" "}
        Quase cheio = até 2 opções livres.
      </p>
      <div className="adm-month-feedback" role="status">
        {loading
          ? "Consultando disponibilidade do mês…"
          : errors
            ? "Alguns dias não puderam ser consultados. Toque em Atualizar para tentar novamente."
            : "Disponibilidade consultada. Toque em um dia para abrir a agenda."}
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
            aria-label={`${dateLabel(d.date)}: ${statuses[d.status]}${d.count !== undefined ? `, ${d.count} opções livres` : ""}. Ver agenda`}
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
                {d.count} {service.category === "natural" ? "reservas" : "horários"} livres
              </strong>
            )}
          </button>
        ))}
      </div>
      {!visible.length && (
        <p className="adm-month-empty">
          {loading
            ? "Aguarde a consulta dos dias."
            : "Nenhum dia neste filtro para o mês selecionado."}
        </p>
      )}
    </section>
  );
}
