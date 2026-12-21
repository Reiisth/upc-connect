import "server-only";

/**
 * Deterministic, system-computed facts added to the Gemini input (prompt version 8):
 * trend directions with exact percentage changes, and internal-consistency checks.
 * Gemini quotes these values; it never computes them. No database access.
 */
export const TREND_METRICS = [
  "attendance.physicalCheckIns", "attendance.averagePerService",
  "contributions.totalAmount", "contributions.count",
  "baptisms.total", "membership.recordsAdded",
] as const;
export type TrendMetric = typeof TREND_METRICS[number];

export const CONSISTENCY_CHECKS = [
  "contribution_type_totals_vs_overall_total", "contribution_type_counts_vs_overall_count",
  "contribution_period_totals_vs_overall_total", "contribution_period_counts_vs_overall_count",
  "attendance_period_check_ins_vs_overall_check_ins", "attendance_period_services_vs_overall_services",
  "attendance_average_vs_check_ins_per_service",
  "baptism_types_vs_overall_total", "baptism_period_totals_vs_overall_total",
] as const;
export type ConsistencyCheck = typeof CONSISTENCY_CHECKS[number];

/** Plain-language descriptions, used by the server-owned report limitation. */
export const CONSISTENCY_CHECK_LABELS: Record<ConsistencyCheck, string> = {
  contribution_type_totals_vs_overall_total: "the contribution total does not equal the sum of the totals by contribution type",
  contribution_type_counts_vs_overall_count: "the contribution count does not equal the sum of the counts by contribution type",
  contribution_period_totals_vs_overall_total: "the contribution total does not equal the sum of the period totals",
  contribution_period_counts_vs_overall_count: "the contribution count does not equal the sum of the period counts",
  attendance_period_check_ins_vs_overall_check_ins: "total physical check-ins do not equal the sum of the period check-ins",
  attendance_period_services_vs_overall_services: "total completed services do not equal the sum of the period services",
  attendance_average_vs_check_ins_per_service: "average attendance per service does not equal check-ins divided by completed services",
  baptism_types_vs_overall_total: "the baptism total does not equal Water plus Holy Ghost baptisms",
  baptism_period_totals_vs_overall_total: "the baptism total does not equal the sum of the period totals",
};

export type DataChecks = {
  trends: { metric: TrendMetric; points: number; firstPeriodStart: string; lastPeriodStart: string;
    firstValue: string; lastValue: string; direction: "increased" | "decreased" | "unchanged" | "insufficient_points";
    changePercent: string | null }[];
  consistencyIssues: { check: ConsistencyCheck; reportedValue: string; computedValue: string }[];
};

/** Only the aggregate fields the checks read (structural, so the analytics payload and the parsed input both fit). */
type CheckSource = {
  attendance: { completedServices: number; physicalCheckIns: number; averagePerService: number | null;
    trend: { periodStart: string; completedServices: number; physicalCheckIns: number; averagePerService: number | null }[] };
  contributions: { count: number; totalAmount: string; byContributionType: { count: number; totalAmount: string }[];
    trend: { periodStart: string; count: number; totalAmount: string }[] };
  baptisms: { total: number; water: number; holyGhost: number; trend: { periodStart: string; total: number }[] };
  membership: { recordCreationTrend: { periodStart: string; value: number }[] };
};
const ZERO = BigInt(0), HUNDRED = BigInt(100);
const cents = (money: string) => BigInt(money.replace(".", ""));
const money = (value: bigint) => `${value / HUNDRED}.${String(value % HUNDRED).padStart(2, "0")}`;
const sum = (values: number[]) => values.reduce((a, b) => a + b, 0);
const plain = (value: number) => (Number.isInteger(value) ? String(value) : String(Math.round(value * 100) / 100));

function trend(metric: TrendMetric, points: { periodStart: string; value: number | null; money?: string }[]): DataChecks["trends"][number] | null {
  const usable = points.filter((p) => p.value !== null);
  if (!usable.length) return null;
  const first = usable[0], last = usable[usable.length - 1];
  const show = (p: typeof first) => p.money ?? plain(p.value as number);
  const base = { metric, points: usable.length, firstPeriodStart: first.periodStart, lastPeriodStart: last.periodStart, firstValue: show(first), lastValue: show(last) };
  if (usable.length < 2) return { ...base, direction: "insufficient_points", changePercent: null };
  const a = first.value as number, b = last.value as number;
  const direction = b > a ? "increased" : b < a ? "decreased" : "unchanged";
  const changePercent = a === 0 ? null : (Math.abs(b - a) / a * 100).toFixed(2);
  return { ...base, direction, changePercent };
}

export function computeDecisionSupportDataChecks(input: CheckSource): DataChecks {
  const { attendance: att, contributions: con, baptisms: bap, membership: mem } = input;
  const trends = [
    trend("attendance.physicalCheckIns", att.trend.map((p) => ({ periodStart: p.periodStart, value: p.physicalCheckIns }))),
    trend("attendance.averagePerService", att.trend.map((p) => ({ periodStart: p.periodStart, value: p.averagePerService }))),
    trend("contributions.totalAmount", con.trend.map((p) => ({ periodStart: p.periodStart, value: Number(cents(p.totalAmount)), money: p.totalAmount }))),
    trend("contributions.count", con.trend.map((p) => ({ periodStart: p.periodStart, value: p.count }))),
    trend("baptisms.total", bap.trend.map((p) => ({ periodStart: p.periodStart, value: p.total }))),
    trend("membership.recordsAdded", mem.recordCreationTrend.map((p) => ({ periodStart: p.periodStart, value: p.value }))),
  ].filter((t): t is NonNullable<typeof t> => t !== null);

  const issues: DataChecks["consistencyIssues"] = [];
  const compare = (check: ConsistencyCheck, reported: string, computed: string) => {
    if (reported !== computed) issues.push({ check, reportedValue: reported, computedValue: computed });
  };
  if (con.byContributionType.length) {
    compare("contribution_type_totals_vs_overall_total", con.totalAmount, money(con.byContributionType.reduce((t, p) => t + cents(p.totalAmount), ZERO)));
    compare("contribution_type_counts_vs_overall_count", String(con.count), String(sum(con.byContributionType.map((p) => p.count))));
  }
  if (con.trend.length) {
    compare("contribution_period_totals_vs_overall_total", con.totalAmount, money(con.trend.reduce((t, p) => t + cents(p.totalAmount), ZERO)));
    compare("contribution_period_counts_vs_overall_count", String(con.count), String(sum(con.trend.map((p) => p.count))));
  }
  if (att.trend.length) {
    compare("attendance_period_check_ins_vs_overall_check_ins", String(att.physicalCheckIns), String(sum(att.trend.map((p) => p.physicalCheckIns))));
    compare("attendance_period_services_vs_overall_services", String(att.completedServices), String(sum(att.trend.map((p) => p.completedServices))));
  }
  if (att.completedServices > 0 && att.averagePerService !== null) {
    const computed = att.physicalCheckIns / att.completedServices;
    if (Math.abs(computed - att.averagePerService) > 0.005) issues.push({ check: "attendance_average_vs_check_ins_per_service", reportedValue: plain(att.averagePerService), computedValue: computed.toFixed(2) });
  }
  compare("baptism_types_vs_overall_total", String(bap.total), String(bap.water + bap.holyGhost));
  if (bap.trend.length) compare("baptism_period_totals_vs_overall_total", String(bap.total), String(sum(bap.trend.map((p) => p.total))));
  return { trends, consistencyIssues: issues };
}

/** Server-owned limitation shown with every report that has a consistency issue, whatever Gemini wrote. */
export function dataCheckLimitation(checks: DataChecks | undefined): string | null {
  const issues = checks?.consistencyIssues ?? [];
  if (!issues.length) return null;
  const parts = issues.map((i) => `${CONSISTENCY_CHECK_LABELS[i.check]} (reported ${i.reportedValue}; computed ${i.computedValue})`);
  let text = `System data check: ${parts.join("; ")}. Verify these records before relying on the affected figures.`;
  let shown = parts.length;
  while (text.length > 350 && shown > 1) {
    shown--;
    text = `System data check: ${parts.slice(0, shown).join("; ")}; and ${issues.length - shown} more. Verify these records before relying on the affected figures.`;
  }
  return text.length > 350 ? `System data check: ${issues.length} inconsistencies were found in the report figures. Verify these records before relying on them.` : text;
}
