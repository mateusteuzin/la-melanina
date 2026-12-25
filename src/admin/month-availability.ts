import { hoursForService, isOpenDay } from "./domain.ts";
import type { Block, BookingHours, Service } from "./domain.ts";

export type DayAvailability = {
  date: string;
  status: "past" | "closed" | "blocked" | "loading" | "error" | "full" | "low" | "free";
  count?: number;
};
export function monthDays(
  month: string,
  service: Service,
  hours: BookingHours,
  blocks: Block[],
  today: string,
): DayAvailability[] {
  const [year, m] = month.split("-").map(Number);
  return Array.from({ length: new Date(year, m, 0).getDate() }, (_, i) => {
    const date = `${month}-${String(i + 1).padStart(2, "0")}`;
    const weekday = new Date(date + "T12:00:00").getDay();
    const status =
      date < today
        ? "past"
        : !isOpenDay(hours, weekday) ||
            !hoursForService(hours, service.category, weekday, service.id).length
          ? "closed"
          : blocks.some(
                (b) =>
                  b.date === date &&
                  (b.time === "dia" ||
                    (b.time === "Cabine" && service.category === "cabine") ||
                    (b.time === "Bronze natural" && service.category === "natural")),
              )
            ? "blocked"
            : "loading";
    return { date, status };
  });
}
// Four read-only requests at a time; cancelled months stop scheduling new work.
export async function queryMonth(
  days: DayAvailability[],
  query: (date: string) => Promise<string[]>,
  update: (day: DayAvailability) => void,
  cancelled: () => boolean,
) {
  const pending = days.filter((d) => d.status === "loading");
  let cursor = 0;
  await Promise.all(
    Array.from({ length: Math.min(4, pending.length) }, async () => {
      while (!cancelled() && cursor < pending.length) {
        const day = pending[cursor++];
        let result: DayAvailability;
        try {
          const count = (await query(day.date)).length;
          result = { ...day, count, status: count === 0 ? "full" : count <= 2 ? "low" : "free" };
        } catch {
          result = { ...day, status: "error" };
        }
        if (!cancelled()) update(result);
      }
    }),
  );
}
