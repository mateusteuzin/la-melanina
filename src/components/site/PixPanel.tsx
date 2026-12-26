import { useEffect, useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Bell, Check, CircleCheck, Clock3, Copy, X } from "lucide-react";
import { dateLabel, money, naturalSlotLabel } from "@/admin/domain";
import { deposit, preview, whatsapp } from "./schedule";
import {
  pixCode,
  pixRpc,
  readPix,
  remember,
  savedSessions,
  type PixStatus,
  type Session,
} from "./pix";
import "./pix.css";

const qr = preview ? "" : import.meta.env.VITE_BOOKING_PIX_QR_URL?.trim() || "";
const titles = {
  waiting: "Pague o sinal",
  review: "Pix informado",
  expired: "Reserva cancelada",
  cancelled: "Reserva cancelada",
  confirmed: "Reserva confirmada",
  received: "Sinal registrado",
  changed: "Reserva alterada",
};
const queryKey = (token: string) => ["pix", token];
const snapshot = (data: PixStatus | null) => ({ data, checkedAt: Date.now() });

export function useReservations() {
  const cache = useQueryClient();
  const [sessions, setSessions] = useState<Session[]>(savedSessions);
  const [opened, setOpened] = useState<string | null>(null);
  const start = (session: Session, data: PixStatus) => {
    cache.setQueryData(queryKey(session.token), snapshot(data));
    cache.invalidateQueries({ queryKey: ["occupied"] });
    const next = [...sessions.filter((s) => s.token !== session.token), session];
    remember(next);
    setSessions(next);
    setOpened(session.token);
  };
  const remove = (token: string) => {
    const next = sessions.filter((s) => s.token !== token);
    remember(next);
    setSessions(next);
    if (opened === token) setOpened(null);
  };
  return { sessions, opened, setOpened, start, remove };
}

function PushChoice({ token }: { token: string }) {
  const [state, set] = useState<"ready" | "saving" | "done" | "failed">("ready");
  if (
    preview ||
    !("serviceWorker" in navigator) ||
    !("PushManager" in window) ||
    !("Notification" in window) ||
    Notification.permission === "denied"
  )
    return null;
  async function enable() {
    set("saving");
    try {
      const allowed = await Notification.requestPermission();
      if (allowed !== "granted") throw new Error();
      const key = await pixRpc<string>("pix_push_key", {});
      if (!key) throw new Error();
      await navigator.serviceWorker.register("/pix-sw.js", { scope: "/" });
      const sw = await navigator.serviceWorker.ready;
      const subscription =
        (await sw.pushManager.getSubscription()) ??
        (await sw.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: key }));
      await pixRpc("subscribe_pix_expiry", {
        p_token: token,
        p_subscription: { endpoint: subscription.endpoint },
      });
      set("done");
    } catch {
      set("failed");
    }
  }
  if (state === "done")
    return <p role="status">Aviso de cancelamento ativado neste dispositivo.</p>;
  return (
    <>
      <button className="pix-notify" disabled={state === "saving"} type="button" onClick={enable}>
        <Bell size={16} />
        {state === "saving" ? "Ativando…" : "Avisar neste aparelho se o prazo vencer"}
      </button>
      {state === "failed" && (
        <p role="status">Aviso indisponível. Acompanhe o prazo aqui no site.</p>
      )}
    </>
  );
}

function clock(seconds: number) {
  return [Math.floor(seconds / 3600), Math.floor(seconds / 60) % 60, seconds % 60]
    .map((n) => String(n).padStart(2, "0"))
    .join(":");
}

type Props = {
  session: Session;
  visible: boolean;
  show: () => void;
  hide: () => void;
  dismiss: () => void;
  rebook: () => void;
};
export function PixPanel({ session, visible, show, hide, dismiss, rebook }: Props) {
  const { token } = session;
  const cache = useQueryClient();
  const dialog = useRef<HTMLDialogElement>(null);
  const [now, tick] = useState(Date.now);
  const [feedback, say] = useState("");
  const [sending, send] = useState(false);
  const [error, setError] = useState(false);
  const query = useQuery({
    queryKey: queryKey(token),
    queryFn: async () => snapshot(await readPix(token)),
    staleTime: 10000,
    retry: 1,
    refetchOnWindowFocus: "always",
    refetchInterval: (q) => (q.state.data?.data?.state === "waiting" ? 60000 : false),
  });
  const status = query.data?.data;
  const waiting = status?.state === "waiting";
  const end =
    status?.deadline && query.data
      ? query.data.checkedAt + Date.parse(status.deadline) - Date.parse(status.now)
      : 0;
  const seconds = Math.max(0, Math.ceil((end - Math.max(now, Date.now())) / 1000));
  const cancelled = status?.state === "expired" || status?.state === "cancelled";
  useEffect(() => {
    if (!visible) return;
    const el = dialog.current!;
    el.showModal();
    return () => el.close();
  }, [visible]);
  useEffect(() => {
    if (!waiting) return;
    tick(Date.now());
    const timer = window.setInterval(() => tick(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, [waiting, end]);
  const refetch = query.refetch;
  useEffect(() => {
    if (waiting && end) {
      const timer = window.setTimeout(() => void refetch(), Math.max(1000, end - Date.now() + 200));
      return () => window.clearTimeout(timer);
    }
    if (cancelled) void cache.invalidateQueries({ queryKey: ["occupied"] });
  }, [waiting, end, cancelled, cache, refetch]);
  useEffect(() => {
    if (status === null) dismiss();
  }, [status, dismiss]);

  const summary = status
    ? status.service +
      " · " +
      dateLabel(status.date) +
      " · " +
      (status.time.startsWith("Vaga ")
        ? "Chegada das 8h às 10h · " + naturalSlotLabel(status.time)
        : status.time)
    : "";
  const href =
    whatsapp +
    "?text=" +
    encodeURIComponent(
      session.message ??
        "Olá! Paguei o sinal de " +
          deposit +
          " via Pix e vou anexar o comprovante. Minha reserva é " +
          summary +
          ".",
    );
  const title = status ? titles[status.state] : "Minha reserva";
  if (!visible)
    return (
      <button
        type="button"
        className="pix-resume"
        onClick={show}
        aria-label={title + " " + summary}
      >
        <Clock3 size={16} />
        {waiting && seconds ? "Voltar ao Pix · " + clock(seconds) : title}
      </button>
    );
  async function report() {
    if (sending || !waiting || !seconds) return;
    setError(false);
    send(true);
    try {
      await cache.cancelQueries({ queryKey: queryKey(token) });
      const updated = await readPix(token, true);
      if (!updated) throw new Error();
      cache.setQueryData(queryKey(token), snapshot(updated));
      if (!preview && updated.state === "review") {
        window.open(href, "_blank", "noopener,noreferrer");
      }
    } catch {
      setError(true);
    } finally {
      send(false);
    }
  }
  return (
    <dialog
      ref={dialog}
      className="bk pix-panel"
      aria-label={title}
      onCancel={(e) => {
        e.preventDefault();
        if (!sending) hide();
      }}
    >
      <form onSubmit={(e) => e.preventDefault()}>
        <header>
          <div className="lm-between">
            <h2>{title}</h2>
            <button
              type="button"
              className="bk-icon"
              onClick={hide}
              disabled={sending}
              aria-label="Fechar"
            >
              <X />
            </button>
          </div>
        </header>
        <div className="bk-body">
          {preview && <p>Simulação local. Nenhum pedido ou pagamento real.</p>}
          {!status && !query.isError && <p role="status">Consultando sua reserva…</p>}
          {status && (
            <p className="pix-summary">
              {summary} · Total {money(status.total)}
            </p>
          )}
          {query.isError || error ? (
            <div role="alert">
              Não foi possível conferir a reserva. Se já pagou, não repita o Pix.{" "}
              <a href={whatsapp} target="_blank" rel="noreferrer">
                Fale com o estúdio.
              </a>
              <button
                className="pix-notify"
                type="button"
                onClick={() => {
                  setError(false);
                  void refetch();
                }}
              >
                Tentar novamente
              </button>
            </div>
          ) : waiting && seconds > 0 && status.deadline ? (
            <>
              <div className="pix-timer">
                <div>
                  <b>Tempo para avisar</b>
                  <span>
                    Até{" "}
                    {new Date(status.deadline).toLocaleString("pt-BR", {
                      timeZone: "America/Fortaleza",
                      day: "2-digit",
                      month: "2-digit",
                      hour: "2-digit",
                      minute: "2-digit",
                      second: "2-digit",
                    })}
                  </span>
                </div>
                <strong role="timer">{clock(seconds)}</strong>
              </div>
              <div className="bk-pay">
                <b>Sinal de {deposit} via Pix</b>
                <p>
                  Confira o nome <strong>Mayara Santos da Silva</strong> no banco. Depois do Pix,
                  volte aqui e toque em <strong>Já paguei</strong> antes do fim do prazo.
                </p>
                {qr && <img src={qr} alt="QR Code Pix do sinal" width="150" />}
                {pixCode && (
                  <div className="lm-between">
                    <input
                      aria-label="Código Pix"
                      readOnly
                      value={pixCode}
                      onFocus={(e) => e.currentTarget.select()}
                    />
                    <button
                      type="button"
                      onClick={async () => {
                        try {
                          await navigator.clipboard.writeText(pixCode);
                          say("Copiado! Volte aqui após pagar.");
                        } catch {
                          say("Selecione o código e copie manualmente.");
                        }
                      }}
                    >
                      <Copy size={17} />
                      Copiar
                    </button>
                  </div>
                )}
                <span role="status">{feedback}</span>
              </div>
              <p className="pix-note">
                Sem aviso ou confirmação do estúdio em 3 horas, a reserva é cancelada. O código é
                fixo. Não pague depois do prazo.
              </p>
              <PushChoice token={token} />
            </>
          ) : waiting ? (
            <p role="status">Conferindo o prazo…</p>
          ) : (
            status && (
              <div className="pix-result" role="status">
                {cancelled ? <Clock3 size={36} /> : <CircleCheck size={36} />}
                <p>
                  {
                    {
                      expired:
                        "As 3 horas terminaram sem aviso do Pix ou confirmação do estúdio. Sua reserva foi cancelada e a vaga foi liberada. Não use o código copiado.",
                      cancelled: "O estúdio cancelou sua reserva. Não use o código copiado.",
                      review:
                        "Seu aviso foi registrado e o prazo parou. Anexe e envie o comprovante no WhatsApp. A Mayara ainda precisa conferir o Pix e confirmar a reserva.",
                      received:
                        "O estúdio registrou um pagamento. Fale com a Mayara para confirmar seu horário.",
                      confirmed:
                        "O estúdio confirmou o atendimento. Para alterações, fale com a Mayara.",
                      changed: "O estúdio alterou sua reserva. Combine o pagamento com a Mayara.",
                      waiting: "",
                    }[status.state]
                  }
                </p>
                {cancelled && (
                  <button type="button" className="lm-pill" onClick={rebook}>
                    Escolher outra vaga
                  </button>
                )}
                {!preview && (
                  <a
                    className={status.state === "review" ? "lm-pill" : "lm-link"}
                    href={status.state === "review" ? href : whatsapp}
                    target="_blank"
                    rel="noreferrer"
                  >
                    {status.state === "review"
                      ? "Enviar comprovante"
                      : cancelled
                        ? "Já pagou? Fale com o estúdio"
                        : "Falar com o estúdio"}
                  </a>
                )}
                <button type="button" className="pix-notify" onClick={dismiss}>
                  Fechar aviso
                </button>
              </div>
            )
          )}
        </div>
        {waiting && seconds > 0 && !query.isError && !error && (
          <footer>
            <button type="button" className="lm-pill" onClick={report} disabled={sending}>
              <Check size={18} />
              {sending
                ? "Registrando…"
                : preview
                  ? "Simular aviso"
                  : "Já paguei · enviar comprovante"}
            </button>
            <small>O site não verifica seu banco. Envie o comprovante pelo WhatsApp.</small>
          </footer>
        )}
      </form>
    </dialog>
  );
}
