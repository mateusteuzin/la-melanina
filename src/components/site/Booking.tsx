import { useEffect, useRef, useState, type FormEvent } from "react";
import { useQueries } from "@tanstack/react-query";
import {
  ArrowLeft,
  ArrowRight,
  CalendarDays,
  Check,
  ChevronLeft,
  ChevronRight,
  CircleCheck,
  Clock3,
  Copy,
  Plus,
  X,
} from "lucide-react";
import {
  todayISO,
  dateLabel,
  money,
  naturalSlotLabel,
  type Category,
  type Service,
} from "@/admin/domain";
import {
  preview,
  deposit,
  getCatalog,
  whatsapp,
  occupied,
  saveReservation,
  slots,
  startDay,
  plusDays,
  type Catalog,
} from "./schedule";
import "./booking.css";
import { ServicePicker } from "./ServicePicker";

const pix = preview ? "" : import.meta.env.VITE_BOOKING_PIX_CODE?.trim() || "";
const qr = preview ? "" : import.meta.env.VITE_BOOKING_PIX_QR_URL?.trim() || "";
const names = ["Serviço", "Data e horário", "Seus dados"];
const arrival = "Chegada das 8h às 10h";
type Props = {
  initial?: Service;
  category: Category;
  changeCategory: (category: Category) => void;
  catalog?: Catalog;
  error: boolean;
  retry: () => void;
  close: () => void;
};
function formatPhone(raw: string) {
  const value = raw
    .replace(/\D/g, "")
    .replace(/^55(?=\d{10,11}$)/, "")
    .slice(0, 11);
  if (value.length <= 2) return value;
  return "(" + value.slice(0, 2) + ") " + value.slice(2).replace(/^(\d{4,5})(\d{4})$/, "$1-$2");
}
function Payment({ paid, change }: { paid: boolean; change: (v: boolean) => void }) {
  const [status, set] = useState("");
  return (
    <div className="bk-pay">
      <b>Sinal de {deposit} via Pix</b>
      {preview ? (
        <p>Esta é uma simulação. Nenhum pagamento será feito.</p>
      ) : pix ? (
        <>
          <p>
            Confira o valor e o nome de Mayara Santos da Silva antes de pagar. Envie o comprovante
            pelo WhatsApp ao finalizar.
          </p>
          {qr && <img src={qr} alt="QR Code Pix" width="160" />}
          <div className="lm-between">
            <input
              aria-label="Código Pix"
              readOnly
              value={pix}
              onFocus={(e) => e.target.select()}
            />
            <button
              type="button"
              onClick={async () => {
                try {
                  await navigator.clipboard.writeText(pix);
                  set("Código copiado.");
                } catch {
                  set("Selecione o código e copie manualmente.");
                }
              }}
            >
              <Copy size={16} />
              Copiar
            </button>
          </div>
          <span role="status">{status}</span>
          <label>
            <input
              type="checkbox"
              checked={paid}
              onChange={(e) => change(e.target.checked)}
              required
            />{" "}
            Já paguei o sinal via Pix
          </label>
        </>
      ) : (
        <a href={whatsapp} target="_blank" rel="noreferrer">
          Pix indisponível. Fale com o estúdio.
        </a>
      )}
    </div>
  );
}
export function Booking({
  initial,
  category,
  changeCategory,
  catalog,
  error,
  retry,
  close,
}: Props) {
  const dialog = useRef<HTMLDialogElement>(null);
  const body = useRef<HTMLDivElement>(null);
  const [step, go] = useState(initial ? 1 : 0);
  const [serviceId, setService] = useState(initial?.id ?? "");
  const [requested, setDate] = useState<string | null>(null);
  const [first, start] = useState(() =>
    initial && catalog ? startDay(catalog.bookingHours, initial) : todayISO(),
  );
  const [time, setTime] = useState("");
  const [extras, setExtras] = useState<string[]>([]);
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [notes, setNotes] = useState("");
  const [paid, setPaid] = useState(false);
  const [warning, warn] = useState("");
  const [busy, setBusy] = useState(false);
  const submitting = useRef(false);
  const [link, setLink] = useState("");
  const [receipt, setReceipt] = useState("");
  const service = catalog?.services.find((s) => s.active && s.id === serviceId);
  const natural = service?.category === "natural";
  const addons = catalog?.addons.filter((a) => extras.includes(a.id)) ?? [];
  const total = money((service?.price ?? 0) + addons.reduce((sum, a) => sum + a.price, 0));
  // Reuse the same five availability checks for the date strip and the time picker.
  const days = Array.from({ length: 5 }, (_, i) => plusDays(first, i));
  const openings = days.map((d) =>
    service && catalog ? slots(catalog.bookingHours, service, d) : [],
  );
  const checks = useQueries({
    queries: days.map((d, i) => ({
      queryKey: ["occupied", serviceId, d],
      queryFn: () => occupied(d, serviceId),
      enabled: step === 1 && openings[i].length > 0,
      retry: 1,
      staleTime: 15000,
    })),
  });
  const free = checks.map((check, i) => openings[i].filter((t) => !check.data?.includes(t)));
  const date = requested ?? days.find((_, i) => free[i].length) ?? first;
  const activeDay = days.indexOf(date);
  const availability = checks[activeDay];
  const available = free[activeDay];
  const choice = natural ? available[0] : available.find((t) => t === time);
  const periods = [
    { title: "Manhã", times: available.filter((t) => t < "12:00") },
    { title: "Tarde", times: available.filter((t) => t >= "12:00" && t < "18:00") },
    { title: "Noite", times: available.filter((t) => t >= "18:00") },
  ];
  useEffect(() => {
    const d = dialog.current!;
    d.showModal();
    return () => d.close();
  }, []);
  useEffect(() => {
    if (body.current) {
      body.current.scrollTop = 0;
      body.current.focus({ preventScroll: true });
    }
  }, [step]);
  function choose(s: Service) {
    changeCategory(s.category);
    const day = startDay(catalog!.bookingHours, s);
    if (s.id !== serviceId) {
      setService(s.id);
      setDate(null);
      start(day);
      setTime("");
      setPaid(false);
    }
    warn("");
    go(1);
  }
  function selectDate(d: string) {
    setDate(d);
    setTime("");
    warn("");
  }
  function page(n: number) {
    const from = plusDays(first, n) < todayISO() ? todayISO() : plusDays(first, n);
    start(from);
    setDate(null);
    setTime("");
    warn("");
  }
  async function submit(event: FormEvent) {
    event.preventDefault();
    if (
      !service ||
      !catalog ||
      submitting.current ||
      busy ||
      step !== 2 ||
      (!preview && (!paid || !pix))
    )
      return;
    if (name.trim().length < 2 || !/^\d{10,11}$/.test(phone.replace(/\D/g, "")))
      return warn("Informe seu nome e um telefone com DDD.");
    submitting.current = true;
    setBusy(true);
    warn("");
    try {
      const [taken, latest] = await Promise.all([occupied(date, serviceId), getCatalog()]);
      const current = latest.services.find((s) => s.id === serviceId && s.active);
      if (
        !current ||
        current.price !== service.price ||
        addons.some((a) => !latest.addons.some((b) => b.id === a.id && b.price === a.price))
      ) {
        retry();
        go(0);
        setExtras([]);
        warn("Os serviços mudaram. Confira os valores antes de continuar.");
        return;
      }
      const remaining = slots(latest.bookingHours, current, date).filter(
        (slot) => !taken.includes(slot),
      );
      // Natural slots share the same arrival window. Never change a timed appointment.
      const confirmedTime = natural && !remaining.includes(time) ? remaining[0] : time;
      if (!confirmedTime || !remaining.includes(confirmedTime)) {
        retry();
        setTime("");
        go(1);
        void availability.refetch();
        warn("Essa vaga não está mais disponível. Escolha outra opção.");
        return;
      }
      const detail =
        dateLabel(date) +
        " · " +
        (natural ? arrival + " · " + naturalSlotLabel(confirmedTime) : confirmedTime);
      const message = [
        "Olá! Gostaria de confirmar minha sessão de " + service.name + ".",
        detail,
        natural ? "Montagem do biquíni das 8h às 10h (1 pessoa)." : "",
        addons.length ? "Adicionais: " + addons.map((a) => a.name).join(", ") : "",
        "Total: " + total,
        "Paguei o sinal de " + deposit + " via Pix. Vou anexar o comprovante.",
        notes.trim() ? "Observações: " + notes.trim() : "",
        "Nome: " + name.trim(),
      ]
        .filter(Boolean)
        .join("\n");
      await saveReservation({
        serviceId,
        name: name.trim(),
        phone: phone.trim(),
        date,
        time: confirmedTime,
        notes: notes.trim(),
        addons: addons.map((a) => a.id),
      });
      setTime(confirmedTime);
      setReceipt(service.name + " · " + detail);
      go(3);
      if (!preview) {
        const href = whatsapp + "?text=" + encodeURIComponent(message);
        setLink(href);
        window.open(href, "_blank", "noopener,noreferrer");
      }
    } catch (e) {
      void availability.refetch();
      warn(
        e instanceof Error
          ? e.message
          : "Não foi possível concluir. Confira a disponibilidade e tente de novo.",
      );
    } finally {
      submitting.current = false;
      setBusy(false);
    }
  }
  return (
    <dialog
      className="bk"
      ref={dialog}
      aria-labelledby="bk-title"
      onCancel={(e) => {
        e.preventDefault();
        if (!busy) close();
      }}
      onClick={(e) => {
        if (e.target === dialog.current && !busy) close();
      }}
    >
      <form onSubmit={submit}>
        <header>
          <div className="lm-between">
            {step > 0 && step < 3 && (
              <button
                type="button"
                className="bk-icon"
                aria-label="Voltar"
                disabled={busy}
                onClick={() => {
                  warn("");
                  go(step - 1);
                }}
              >
                <ArrowLeft />
              </button>
            )}
            <h2 id="bk-title">
              {step === 3
                ? preview
                  ? "Simulação concluída"
                  : "Solicitação enviada"
                : "Agendar horário"}
            </h2>
            <button
              type="button"
              aria-label="Fechar"
              className="bk-icon"
              disabled={busy}
              onClick={close}
            >
              <X />
            </button>
          </div>
          {step < 3 && (
            <ol>
              {names.map((item, i) => (
                <li
                  key={item}
                  aria-current={i === step ? "step" : undefined}
                  className={i <= step ? "done" : ""}
                >
                  {i < step ? <Check size={14} /> : i + 1 + "."} {item}
                </li>
              ))}
            </ol>
          )}
        </header>
        <div className="bk-body" ref={body} tabIndex={-1} inert={busy}>
          {step === 0 && (
            <>
              {catalog ? (
                <ServicePicker
                  services={catalog.services}
                  category={category}
                  change={changeCategory}
                  choose={choose}
                />
              ) : error ? (
                <button type="button" onClick={retry}>
                  Sem conexão. Tentar novamente
                </button>
              ) : (
                <p>Carregando serviços…</p>
              )}
            </>
          )}
          {step === 1 && service && (
            <>
              <div className="lm-between bk-selection">
                <b>{service.name}</b>
                <button type="button" onClick={() => go(0)}>
                  Trocar
                </button>
              </div>
              <div className="lm-between bk-date">
                <b>Escolha o dia</b>
                <label>
                  <CalendarDays size={16} />
                  {dateLabel(date)}
                  <input
                    type="date"
                    min={todayISO()}
                    aria-label="Outra data"
                    value={date}
                    onClick={(e) => {
                      try {
                        e.currentTarget.showPicker();
                      } catch {
                        /* native date control */
                      }
                    }}
                    onChange={(e) => {
                      const v = e.target.value;
                      if (v && v >= todayISO()) {
                        start(v);
                        selectDate(v);
                      }
                    }}
                  />
                </label>
              </div>
              <div className="bk-days">
                <button
                  type="button"
                  aria-label="Dias anteriores"
                  disabled={first <= todayISO()}
                  onClick={() => page(-5)}
                >
                  <ChevronLeft />
                </button>
                {days.map((d, i) => {
                  const status = !openings[i].length
                    ? "Fechado"
                    : checks[i].isError
                      ? "Verificar"
                      : checks[i].isFetching
                        ? "…"
                        : free[i].length === 0
                          ? "Lotado"
                          : free[i].length === 1
                            ? "1 vaga"
                            : free[i].length + " vagas";
                  const day = new Date(d + "T12:00:00Z");
                  return (
                    <button
                      type="button"
                      key={d}
                      aria-label={dateLabel(d) + ", " + status}
                      aria-pressed={d === date}
                      disabled={!free[i].length && !checks[i].isError}
                      onClick={() => selectDate(d)}
                    >
                      {day
                        .toLocaleDateString("pt-BR", { weekday: "short", timeZone: "UTC" })
                        .replace(".", "")}
                      <b>
                        {d.slice(-2)}
                        {d.slice(5, 7) !== date.slice(5, 7) && <small>/{d.slice(5, 7)}</small>}
                      </b>
                      <small>{status}</small>
                    </button>
                  );
                })}
                <button type="button" aria-label="Próximos dias" onClick={() => page(5)}>
                  <ChevronRight />
                </button>
              </div>
              <div className="bk-hours">
                {availability.isFetching ? (
                  <p role="status">Consultando agenda…</p>
                ) : availability.isError ? (
                  <button type="button" onClick={() => availability.refetch()}>
                    Erro ao consultar. Tentar novamente
                  </button>
                ) : !available.length ? (
                  <p>Sem horários neste dia. Escolha outra data.</p>
                ) : natural ? (
                  <div className="bk-arrival">
                    <b>
                      <Clock3 size={18} />
                      {arrival}
                    </b>
                    <p>Uma vaga por pessoa. Chegue até as 10h para a montagem do biquíni.</p>
                    <small>
                      {available.length}{" "}
                      {available.length === 1 ? "vaga disponível" : "vagas disponíveis"}
                    </small>
                  </div>
                ) : (
                  <>
                    {periods
                      .filter((period) => period.times.length)
                      .map((period) => (
                        <div key={period.title} className="bk-period">
                          <b>{period.title}</b>
                          <div className="bk-times">
                            {period.times.map((t) => (
                              <button
                                type="button"
                                key={t}
                                aria-pressed={time === t}
                                onClick={() => {
                                  setDate(date);
                                  setTime(t);
                                  warn("");
                                }}
                              >
                                {t}
                              </button>
                            ))}
                          </div>
                        </div>
                      ))}
                  </>
                )}
              </div>
              {!!catalog?.addons.length && (
                <details>
                  <summary>
                    Adicionais {extras.length ? "(" + extras.length + ")" : "(opcional)"}
                    <Plus size={18} />
                  </summary>
                  {catalog.addons.map((a) => (
                    <label key={a.id}>
                      <input
                        type="checkbox"
                        checked={extras.includes(a.id)}
                        onChange={(e) =>
                          setExtras(
                            e.target.checked
                              ? [...extras, a.id]
                              : extras.filter((id) => id !== a.id),
                          )
                        }
                      />
                      {a.name}
                      <span>+ {money(a.price)}</span>
                    </label>
                  ))}
                </details>
              )}
            </>
          )}
          {step === 2 && service && (
            <>
              <div className="bk-recap">
                <div className="lm-between bk-selection">
                  <b>{service.name}</b>
                  <button type="button" onClick={() => go(1)}>
                    Editar
                  </button>
                </div>
                <span>
                  {dateLabel(date)} · {natural ? arrival : time}
                </span>
                {natural && <p>Reserva para 1 pessoa</p>}
                {!!addons.length && <p>+ {addons.map((a) => a.name).join(", ")}</p>}
              </div>
              <label>
                Seu nome
                <input
                  id="booking-name"
                  autoComplete="name"
                  value={name}
                  placeholder="Nome e sobrenome"
                  onChange={(e) => setName(e.target.value)}
                  required
                  minLength={2}
                  maxLength={120}
                />
              </label>
              <label>
                WhatsApp com DDD
                <input
                  id="booking-phone"
                  type="tel"
                  value={phone}
                  autoComplete="tel"
                  placeholder="(88) 99999-9999"
                  onChange={(e) => setPhone(formatPhone(e.target.value))}
                  required
                  minLength={14}
                />
              </label>
              <label>
                Observações (opcional)
                <input
                  value={notes}
                  placeholder="Algo que precisamos saber?"
                  maxLength={500}
                  onChange={(e) => setNotes(e.target.value)}
                />
              </label>
              <div className="bk-terms">
                Alterações e cancelamentos com menos de 24h não têm devolução do sinal.{" "}
                {service.category !== "clareamento" &&
                  "Tolerância de " +
                    (natural ? "30" : "10") +
                    " minutos. Após esse prazo, a sessão pode ser cancelada ou remarcada conforme a disponibilidade."}
              </div>
              <Payment paid={paid} change={setPaid} />
            </>
          )}
          {step === 3 && (
            <div className="bk-success">
              <CircleCheck size={56} />
              <h3>{receipt}</h3>
              <p>
                {preview
                  ? "Nenhuma reserva foi criada. Não é preciso pagar nem enviar mensagem."
                  : "Envie o comprovante pelo WhatsApp para o estúdio confirmar seu horário."}
              </p>
              {link && (
                <a className="lm-pill" href={link} target="_blank" rel="noreferrer">
                  Enviar comprovante
                </a>
              )}
              <button type="button" onClick={close}>
                Voltar ao site
              </button>
            </div>
          )}
        </div>
        {step < 3 && (
          <footer>
            {warning && (
              <p role="alert">
                {warning}{" "}
                {paid && !preview && (
                  <a className="underline" href={whatsapp} target="_blank" rel="noreferrer">
                    Já pagou? Fale com o estúdio antes de pagar novamente.
                  </a>
                )}
              </p>
            )}
            {step > 0 && (
              <div className="lm-between">
                <div>
                  Total<b>{total}</b>
                </div>
                {step === 1 ? (
                  <button
                    key="next"
                    className="lm-pill"
                    type="button"
                    disabled={!choice || availability.isFetching || availability.isError}
                    onClick={() => {
                      if (choice) {
                        setDate(date);
                        setTime(choice);
                        warn("");
                        go(2);
                      }
                    }}
                  >
                    Continuar
                    <ArrowRight size={18} />
                  </button>
                ) : (
                  <button
                    key="submit"
                    type="submit"
                    disabled={busy || (!preview && (!pix || !paid))}
                    className="lm-pill"
                  >
                    {busy ? "Aguarde…" : preview ? "Simular reserva" : "Finalizar no WhatsApp"}
                  </button>
                )}
              </div>
            )}
            <small>
              {preview
                ? "Prévia local · Horários simulados"
                : "Sinal de " + deposit + " via Pix para confirmar"}
            </small>
          </footer>
        )}
      </form>
    </dialog>
  );
}
