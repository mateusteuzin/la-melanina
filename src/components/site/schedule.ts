import {
  defaultBookingHours,
  seedServices,
  seedAddons,
  todayISO,
  isOpenDay,
  hoursForService,
  naturalTimes,
  type BookingHours,
  type Service,
  type Category,
} from "@/admin/domain";
import type { loadCatalog, BookingInput } from "@/admin/store";
import natural from "@/assets/studio/natural.webp";
import cabine from "@/assets/studio/cabine.webp";
import creme from "@/assets/studio/creme.webp";

export const categories: { id: Category; title: string; short: string; photo: string }[] = [
  { id: "natural", title: "Bronze natural", short: "Natural", photo: natural },
  { id: "cabine", title: "Bronze em cabine", short: "Cabine", photo: cabine },
  { id: "clareamento", title: "Clareamento", short: "Clareamento", photo: creme },
];
export const whatsapp = "https://wa.me/558896241621";
export const deposit = "R$ 15,00";
export const preview =
  import.meta.env.DEV || ["localhost", "127.0.0.1", "[::1]"].includes(location.hostname);
export type Catalog = Awaited<ReturnType<typeof loadCatalog>>;
export const getCatalog = async (): Promise<Catalog> =>
  preview
    ? { services: seedServices, addons: seedAddons, bookingHours: defaultBookingHours }
    : (await import("@/admin/store")).loadCatalog();
export const occupied = async (date: string, id: string): Promise<string[]> =>
  preview ? [] : (await import("@/admin/store")).unavailable(date, id);
export async function saveReservation(input: BookingInput) {
  if (!preview) await (await import("@/admin/store")).createBooking(input);
}
export function plusDays(day: string, n: number) {
  const d = new Date(day + "T12:00:00Z");
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}
export function slots(hours: BookingHours, service: Service, day: string) {
  const today = todayISO();
  const weekday = new Date(day + "T12:00:00Z").getUTCDay();
  if (day < today || !isOpenDay(hours, weekday)) return [];
  const now =
    day === today
      ? new Intl.DateTimeFormat("pt-BR", {
          timeZone: "America/Fortaleza",
          hour: "2-digit",
          minute: "2-digit",
          hourCycle: "h23",
        }).format(new Date())
      : "";
  if (service.category === "natural") return now < "10:00" ? naturalTimes : [];
  return hoursForService(hours, service.category, weekday, service.id).filter((t) => t > now);
}
export function startDay(hours: BookingHours, service: Service) {
  const today = todayISO();
  for (let i = 0; i <= 7; i++) {
    const day = plusDays(today, i);
    if (slots(hours, service, day).length) return day;
  }
  return today;
}
