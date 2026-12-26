import { active, paid, retainedPayments, type Appointment } from './domain.ts';

export function moveDay(iso: string, delta: number) {
  const date = new Date(iso + 'T12:00:00Z');
  date.setUTCDate(date.getUTCDate() + delta);
  return date.toISOString().slice(0, 10);
}

export function weekOf(iso: string) {
  const offset = new Date(iso + 'T12:00:00Z').getUTCDay();
  return Array.from({ length: 7 }, (_, i) => moveDay(iso, i - offset));
}

function normalize(s: string) {
  return s
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim()
    .toLowerCase();
}

export function matches(query: string, name: string, phone = '', service = '') {
  const text = normalize(query);
  const digits = text.replace(/\D/g, '');
  return (
    normalize(name + ' ' + service).includes(text) ||
    (!!digits && /^[+()\s.\d-]+$/.test(text) && phone.replace(/\D/g, '').includes(digits))
  );
}

export function appointmentGroups(rows: Appointment[], byDay: boolean) {
  const groups = new Map<string, Appointment[]>();
  const ordered = [...rows].sort(
    (a, b) =>
      a.date.localeCompare(b.date) || a.time.localeCompare(b.time, 'pt-BR', { numeric: true })
  );
  for (const a of ordered) {
    const title = !byDay
      ? a.date
      : a.category === 'natural'
        ? 'Bronze natural'
        : Number(a.time.slice(0, 2)) < 12
          ? 'Manhã'
          : 'Tarde e noite';
    if (!groups.has(title)) groups.set(title, []);
    groups.get(title)!.push(a);
  }
  return Array.from(groups);
}

export function dailyTotals(rows: Appointment[], day: string) {
  const booked = rows.filter((a) => a.date === day && active(a.status));
  return {
    booked: booked.length,
    pending: booked.filter((a) => a.status === 'pendente').length,
    balance: booked.reduce((n, a) => n + Math.max(0, a.amount - paid(a)), 0),
    received: rows.reduce(
      (n, a) => n + retainedPayments(a).reduce((v, p) => v + (p.date === day ? p.amount : 0), 0),
      0
    ),
  };
}
