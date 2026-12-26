import type { BookingInput } from "@/admin/store";
import { preview } from "./schedule";

export const pixCode = preview ? "" : import.meta.env.VITE_BOOKING_PIX_CODE?.trim() || "";

export type PixStatus = {
  state: "waiting" | "review" | "expired" | "cancelled" | "confirmed" | "received" | "changed";
  service: string;
  date: string;
  time: string;
  total: number;
  deadline: string | null;
  now: string;
};
export type Session = {
  token: string;
  started: number;
  // Only keep the detailed WhatsApp message in memory, never in localStorage.
  message?: string;
};

const storageKey = "la-melanina:pix:1";
export function savedSessions(): Session[] {
  if (preview) return [];
  try {
    const saved = JSON.parse(localStorage.getItem(storageKey) || "[]");
    return saved
      .filter((s: Session) => /^[0-9a-f-]{36}$/.test(s.token) && Date.now() - s.started < 86400000)
      .slice(-5);
  } catch {
    return [];
  }
}

export function remember(sessions: Session[]) {
  if (preview) return;
  try {
    localStorage.setItem(
      storageKey,
      JSON.stringify(sessions.map(({ token, started }) => ({ token, started }))),
    );
  } catch {
    // The checkout still works while this page is open in private browsing.
  }
}

export async function pixRpc<T>(name: string, params: object): Promise<T> {
  const { supabase } = await import("@/admin/store");
  if (!supabase || preview) throw new Error("Conexão indisponível.");
  const { data, error } = await supabase.rpc(name, params);
  if (error)
    throw new Error(
      error.message.includes("conflito")
        ? "Este horário acabou de ser reservado. Escolha outro."
        : error.message || "Não foi possível consultar o pedido.",
    );
  return data as T;
}

const simulated = new Map<string, PixStatus>();

export async function reserve(token: string, input: BookingInput, service: string, total: number) {
  if (preview) {
    simulated.set(token, {
      state: "waiting",
      service,
      total,
      time: input.time,
      date: input.date,
      now: new Date().toISOString(),
      deadline: new Date(Date.now() + 10800000).toISOString(),
    });
    return simulated.get(token)!;
  }
  // A customer may leave the tab while the response is in transit.
  const saved = savedSessions().filter((s) => s.token !== token);
  remember([...saved, { token, started: Date.now() }]);
  try {
    return await pixRpc<PixStatus>("start_pix_booking", { p_token: token, p_input: input });
  } catch (cause) {
    const existing = await readPix(token);
    if (existing) return existing;
    remember(saved);
    throw cause;
  }
}

export async function readPix(token: string, report = false) {
  if (preview) {
    const data = simulated.get(token)!;
    if (data.state === "waiting" && Date.parse(data.deadline!) <= Date.now())
      data.state = "expired";
    if (data.state === "waiting" && report) data.state = "review";
    return { ...data, now: new Date().toISOString() };
  }
  return pixRpc<PixStatus | null>("pix_booking", { p_token: token, p_report: report });
}
