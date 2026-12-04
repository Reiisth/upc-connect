import { serviceStartInstant } from "./manila-time";

const serviceDate = new Intl.DateTimeFormat("en-PH", {month:"short",day:"numeric",year:"numeric"});
const serviceTime = new Intl.DateTimeFormat("en-PH", {hour:"numeric",minute:"2-digit"});

export function formatServiceDate(value: string) {
  const [year, month, day] = value.split("-").map(Number);
  return year && month && day ? serviceDate.format(new Date(year, month - 1, day)) : "—";
}

export function formatStartTime(value: string | null) {
  if (!value) return "—";
  const [hour, minute] = value.split(":").map(Number);
  return Number.isFinite(hour) && Number.isFinite(minute)
    ? serviceTime.format(new Date(2000, 0, 1, hour, minute)) : value;
}
export function serviceDurationMinutes(date: string, startTime: string | null, endedAt?: string | null) {
  if (!startTime || !endedAt) return null;
  const end = Date.parse(endedAt);
  if (!Number.isFinite(end)) return null;
  try {
    return Math.max(0, Math.round((end - serviceStartInstant(date, startTime)) / 60_000));
  } catch {
    return null;
  }
}

export function formatServiceDuration(minutes: number) {
  return `${Math.floor(minutes / 60)}h ${minutes % 60}m`;
}
