const dayMs = 86_400_000;

export function calendarDate(value: string) {
  const day = value.slice(0, 10);
  return /^\d{4}-\d{2}-\d{2}$/.test(day) && !day.startsWith("0000-") &&
    Number.isFinite(Date.parse(day)) && new Date(day).toISOString().slice(0, 10) === day ? day : "";
}

function isoDate(ms: number) {
  const date = new Date(ms).toISOString().slice(0, 10);
  return calendarDate(date);
}

export function moveCalendarDay(day: string, amount: number) {
  return isoDate(Date.parse(day) + amount * dayMs);
}

export function moveCalendarMonth(day: string, amount: number) {
  const date = new Date(day);
  const dayOfMonth = date.getUTCDate();
  date.setUTCDate(1);
  date.setUTCMonth(date.getUTCMonth() + amount);
  const end = new Date(date);
  end.setUTCMonth(end.getUTCMonth() + 1, 0);
  date.setUTCDate(Math.min(dayOfMonth, end.getUTCDate()));
  return isoDate(date.getTime());
}

export function calendarWeeks(day: string) {
  const first = `${day.slice(0, 7)}-01`;
  const offset = new Date(first).getUTCDay();
  return Array.from({ length: 6 }, (_, week) =>
    Array.from({ length: 7 }, (_, weekday) => moveCalendarDay(first, week * 7 + weekday - offset)),
  );
}
