import { AnimatedNumber } from "@/components/ui/animated-number";
import { ArrowDownRight, ArrowRight, ArrowUpRight } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { Sparkline } from "@/components/ui/sparkline";
import { memberStatusSnapshot, memberStatusTotal } from "@/lib/analytics/member-status-presentation";
import { contributionTicker } from "@/lib/contribution-comparison";
import type { AnalyticsOverview, MemberStatusHistory } from "@/lib/analytics/types";
import { formatReportDate, formatReportNumber } from "./presentation";

export const dashboardKpiLabelClass = "text-base font-semibold text-slate-600";

// Plot ledger snapshots, including decreases. Never reconstruct membership from registrations.
function statusTrend(history: MemberStatusHistory | null, date: string) {
  const points = (history?.points ?? []).filter(point => point.asOfDate <= date);
  const lastUnknown = points.findLastIndex(point => memberStatusTotal(point) === null);
  const known = points.slice(lastUnknown + 1);
  const step = Math.max(1, Math.ceil(known.length / 64));
  return known.filter((_, index) => (index + 1) % step === 0 || index === known.length - 1);
}

export default function MembershipOverviewCard({ overview, previous, statusHistory = null, previousStatusHistory = null, departures = null }: { overview: AnalyticsOverview; previous: AnalyticsOverview | null; statusHistory?: MemberStatusHistory | null; previousStatusHistory?: MemberStatusHistory | null; departures?: number | null }) {
  const status = memberStatusSnapshot(overview, statusHistory);
  const total = memberStatusTotal(status);
  const priorStatus = previous ? memberStatusSnapshot(previous, previousStatusHistory) : null;
  const prior = priorStatus ? memberStatusTotal(priorStatus) : null;
  const comparison = contributionTicker(total, prior);
  const fromZero = prior === 0 && total !== null && total > 0;
  const direction = fromZero ? "up" : comparison.direction;
  const Icon = direction === "up" ? ArrowUpRight : direction === "down" ? ArrowDownRight : ArrowRight;
  const text = fromZero ? `+${formatReportNumber(total)} vs previous period`
    : comparison.percent === null ? comparison.label : `${direction === "up" ? "+" : direction === "down" ? "−" : ""}${comparison.percent} vs previous period`;
  const animatedGrowth = fromZero ? `+${formatReportNumber(total)}` : comparison.percent === null ? null : `${direction === "up" ? "+" : direction === "down" ? "−" : ""}${comparison.percent}`;
  const points = statusTrend(statusHistory, status.date);
  const previousPoints = priorStatus ? statusTrend(previousStatusHistory, priorStatus.date) : [];
  const values = points.map(point => memberStatusTotal(point)!);
  const previousValues = previousPoints.map(point => memberStatusTotal(point)!);
  const labels = points.map(point => `As of ${formatReportDate(point.asOfDate)}`);
  const previousLabels = previousPoints.map(point => `As of ${formatReportDate(point.asOfDate)}`);
  return <Card className="min-w-0 border-blue-200/70" role="region" aria-label="Total Members">
    <CardContent className="flex h-full min-w-0 flex-col gap-2 p-5 sm:p-6">
      <div className="grid min-w-0 grid-cols-[minmax(0,1fr)_minmax(0,0.85fr)] items-start gap-3 sm:gap-5">
        <div className="min-w-0 space-y-1">
          <h2 className={dashboardKpiLabelClass}>Total Members</h2>
          <AnimatedNumber as="p" className="break-words text-5xl font-semibold leading-none tracking-tight tabular-nums text-[#203264] sm:text-6xl" value={formatReportNumber(total)} />
          <p className="text-xs text-slate-500">As of <time dateTime={status.date}>{formatReportDate(status.date)}</time></p>
        </div>
        <div className="min-w-0 space-y-2">
        <p className={`flex items-start justify-end gap-1 text-right text-base font-semibold tabular-nums ${direction === "up" ? "text-emerald-700" : direction === "down" ? "text-red-700" : "text-slate-500"}`}
          title={priorStatus ? `Compared with total members on ${formatReportDate(priorStatus.date)}` : undefined}
          aria-label={`Membership growth: ${text}`}>
          <Icon className="mt-0.5 h-5 w-5 shrink-0" aria-hidden="true" /><span>{animatedGrowth === null ? text : <AnimatedNumber value={animatedGrowth} />}</span>
        </p>
          {values.length ? <>
            <Sparkline values={values} previousValues={previousValues} pointLabels={labels} previousPointLabels={previousLabels} scaleKey="reports:historical-members" label={`Total members from ${overview.range.from} to ${status.date}, ending at ${formatReportNumber(total)}. Each point is active plus inactive members at that date.${previousValues.length ? ` Grey comparison: ${previous!.range.from} to ${priorStatus!.date}, ending at ${formatReportNumber(prior)}. Periods align by relative progress.` : ""}`} className="min-w-0 text-[#5D94E8]" />
            <div className="flex flex-wrap justify-end gap-x-3 gap-y-1 text-[10px] text-slate-500" aria-hidden="true"><span className="inline-flex items-center gap-1"><span className="h-0.5 w-3 bg-[#5D94E8]" />Current</span>{previousValues.length > 0 && <span className="inline-flex items-center gap-1"><span className="h-0.5 w-3 bg-slate-400" />Previous</span>}</div>
          </> : <p className="text-right text-xs text-slate-500">Membership history unavailable</p>}
        </div>
      </div>
      <dl className="mt-auto grid grid-cols-2 divide-x divide-slate-200 border-t border-slate-200/80 pt-4">
        <div className="min-w-0 pr-4" title="Member registrations within the selected date range.">
          <dt className="text-sm font-medium text-slate-500 sm:text-base">New Members</dt>
          <AnimatedNumber as="dd" value={formatReportNumber(overview.membership.recordsAddedInRange)} className="mt-1 break-words text-2xl font-semibold tabular-nums text-[#203264] sm:text-3xl" />
        </div>
        <div className="min-w-0 pl-4" title="Recorded departures from the church during the selected date range. Branch transfers are excluded.">
          <dt className="text-sm font-medium text-slate-500 sm:text-base">Departures</dt>
          <AnimatedNumber as="dd" value={formatReportNumber(departures)} className="mt-1 break-words text-2xl font-semibold tabular-nums text-[#203264] sm:text-3xl" />
        </div>
      </dl>
    </CardContent>
  </Card>;
}
