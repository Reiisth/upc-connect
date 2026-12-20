"use server";

import { getDepartmentMemberCounts, getMemberStatusHistory, getContributionContributorTotals } from "@/lib/analytics/server";
import { analyticsToday } from "@/lib/analytics/date-range";
import type { AnalyticsDateRange, AnalyticsGrouping } from "@/lib/analytics/types";
import type { BranchChartData } from "./ScopedReportChart";
import { formatReportDate, formatReportPercent } from "./presentation";

export async function loadChartBranch(
  chart: "departments" | "status-trend" | "status-distribution" | "contributor-types",
  range: AnalyticsDateRange,
  grouping: AnalyticsGrouping,
  branchId: string,
): Promise<BranchChartData> {
  if (!branchId) throw new Error("Choose a branch.");
  const request = { branchId, range: { preset: "custom" as const, ...range }, grouping };
  if (chart === "contributor-types") {
    const totals = await getContributionContributorTotals(request);
    return { labels: ["Member", "Visitor", "Anonymous"],
      series: [{ label: "Contributions", values: [totals.member, totals.visitor, totals.anonymous] }] };
  }
  if (chart === "departments") {
    const counts = await getDepartmentMemberCounts(request);
    return { labels: counts.map(row => row.name), series: [{ label: "Members", values: counts.map(row => row.count) }] };
  }
  if (chart !== "status-trend" && chart !== "status-distribution") throw new Error("Unknown chart.");
  const history = await getMemberStatusHistory(request);
  if (chart === "status-trend") return {
    labels: history.points.map(point => formatReportDate(point.asOfDate)),
    series: [
      { label: "Active Members", values: history.points.map(point => point.active) },
      { label: "Inactive Members", values: history.points.map(point => point.inactive) },
    ],
  };
  const date = [range.to, analyticsToday(new Date())].sort()[0];
  const point = history.points.find(point => point.asOfDate === date);
  const active = point?.active ?? null;
  const inactive = point?.inactive ?? null;
  const total = (active ?? 0) + (inactive ?? 0);
  return {
    labels: ["Active Members", "Inactive Members"],
    series: [{ label: "Members", values: [active, inactive] }],
    centerValue: active !== null && inactive !== null && total > 0 ? formatReportPercent(active / total * 100) : undefined,
    unavailable: active === null || inactive === null,
  };
}
