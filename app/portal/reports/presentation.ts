import { validAnalyticsDate } from "@/lib/analytics/date-range";

const reportDate = new Intl.DateTimeFormat("en-PH", {month:"short",day:"numeric",year:"numeric",timeZone:"Asia/Manila"});
const reportNumbers = [0,1,2].map(maximumFractionDigits => new Intl.NumberFormat("en-PH", {maximumFractionDigits}));

export function formatReportNumber(value: number | null, maximumFractionDigits = 2): string {
  return value === null || !Number.isFinite(value) ? "Unavailable" : (reportNumbers[maximumFractionDigits] ?? new Intl.NumberFormat("en-PH", { maximumFractionDigits })).format(value);
}
export function formatReportPercent(value: number | null): string {
  return value === null || !Number.isFinite(value) ? "Unavailable" : `${formatReportNumber(value, 1)}%`;
}
export function formatReportDate(value: string): string {
  return validAnalyticsDate(value) ? reportDate
    .format(new Date(`${value}T00:00:00+08:00`)) : "Unavailable";
}

/** Aggregate amounts can exceed the operational single-record safe-cent formatter. Never parse as Number. */
export function formatReportMoney(value: string | null): string {
  const match = value === null ? null : /^(\d+)(?:\.(\d{1,2}))?$/.exec(value);
  if (!match) return "Unavailable";
  const whole = match[1].replace(/^0+(?=\d)/, "").replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  return `₱${whole}.${(match[2] ?? "").padEnd(2, "0")}`;
}

const compactMoneyFormats = [3, 2, 1, 0].map(maximumFractionDigits =>
  new Intl.NumberFormat("en", { notation: "compact", maximumFractionDigits }),
);

/** Keep the exact figure first, then offer progressively shorter peso amounts. */
export function reportMoneyVariants(formatted: string): string[] {
  const match = /^\u20b1([\d,]+)\.\d{2}$/.exec(formatted);
  if (!match) return [formatted];
  const pesos = BigInt(match[1].replaceAll(",", ""));
  if (pesos < BigInt(1000)) return [formatted];
  return [...new Set([formatted, ...compactMoneyFormats.map(formatter => `\u20b1${formatter.format(pesos)}`)])];
}

/** Formatting coordinates only: integer ratios on a relative 0–100 axis; original money stays exact in tooltips/tables. */
export function relativeMoneyCoordinates(series: readonly (readonly (string | null)[])[]): number[][] {
  const cents = series.map((values) => values.map((value) => {
    const match = value === null ? null : /^(\d+)(?:\.(\d{1,2}))?$/.exec(value);
    return match ? BigInt(`${match[1]}${(match[2] ?? "").padEnd(2, "0")}`) : BigInt(0);
  }));
  const largest = cents.flat().reduce((max, value) => value > max ? value : max, BigInt(0));
  return cents.map((values) => values.map((value) => largest === BigInt(0) ? 0 : Number(value * BigInt(10000) / largest) / 100));
}

/** Keep report-history descriptions brief, including older saved documents. */
export function briefReportDescription(value: string): string {
  const text = value.replace(/\s+/g, " ").trim();
  return text.length <= 120 ? text : `${text.slice(0, 117).trimEnd()}...`;
}
