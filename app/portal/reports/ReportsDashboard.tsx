import { CHART_COLORS, HOLY_GHOST_COLOR } from "@/lib/chart-colors";
import { AnimatedNumber } from "@/components/ui/animated-number";
import type { ReactNode } from "react";
import { Card, CardContent } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import type { AnalyticsOverview, MemberStatusHistory, MostAttendedService, DepartmentMemberCount, ContributorTotals, ContributorAverages } from "@/lib/analytics/types";
import { memberStatusSnapshot, memberStatusTotal } from "@/lib/analytics/member-status-presentation";
import { formatContributionType, formatPaymentMethod } from "@/app/portal/contributions/types";
import { formatServiceType } from "@/app/portal/services/types";
import { METHOD_LABELS, OUTCOME_LABELS, type FollowUpMethod, type FollowUpOutcome } from "@/app/portal/follow-ups/types";
import ReportChart from "./ReportChart";
import ScopedReportChart, { type BranchChartData } from "./ScopedReportChart";
import { loadChartBranch } from "./chart-branch-actions";
import ServiceTypeAttendanceChart from "./ServiceTypeAttendanceChart";
import ReportDashboardGroups from "./ReportDashboardGroups";
import ReportComparisonTicker, { type ReportComparison } from "./ReportComparisonTicker";
import MembershipOverviewCard, { dashboardKpiLabelClass } from "./MembershipOverviewCard";
import ReportMoneyMetric from "./ReportMoneyMetric";
import Stats from "./DashboardMetrics";
import { dashboardChartGrid, dashboardOverviewGrid, dashboardSecondaryGrid, dashboardSecondaryCardBody, membershipChartsGrid, membershipPlotHeight } from "./dashboard-layout";
import MigrationAnalyticsPanel from "./MigrationAnalyticsPanel";
import Link from "@/components/ui/intent-link";
import type { MigrationAnalytics } from "@/lib/member-migrations/server";
import { FeedbackMessage } from "@/components/ui/feedback-message";
import { formatReportDate, formatReportMoney, formatReportNumber, formatReportPercent } from "./presentation";


const count = (value: number | null) => formatReportNumber(value);
function Section({ id, title, description, current, children }: { id: string; title: string; description?: string; current?: string; children: ReactNode }) {
  return <section id={id} aria-labelledby={`${id}-heading`} className="min-w-0 space-y-4">
    <div className="space-y-1"><div className="flex flex-wrap items-center gap-3"><h2 id={`${id}-heading`} className="font-radio-canada text-xl font-semibold text-[#203264]">{title}</h2>
      {current && <span className="rounded-full bg-blue-100 px-2.5 py-1 text-[11px] font-medium text-blue-800">Current · {current}</span>}
    </div>{description && <p className="max-w-3xl text-sm leading-relaxed text-slate-500">{description}</p>}</div>
    {children}
  </section>;
}

export default function ReportsDashboard({ overview: data, previous = null, serviceTypeNames = {}, migration = null, statusHistory = null, previousStatusHistory = null, mostAttendedService, departmentCounts = null, contributorTotals = null, contributorAverages = null, allBranches, initialTab, migrationRecordsHref }: { overview: AnalyticsOverview; previous?: AnalyticsOverview | null; serviceTypeNames?: Record<string, string>; migration?: MigrationAnalytics | null; statusHistory?: MemberStatusHistory | null; previousStatusHistory?: MemberStatusHistory | null; mostAttendedService?: MostAttendedService | null; departmentCounts?: DepartmentMemberCount[] | null; contributorTotals?: ContributorTotals | null; contributorAverages?: ContributorAverages | null; allBranches?: boolean; initialTab?: string; migrationRecordsHref?: string }) {
  const { membership, attendance, inactivity, followUps, contributions, baptisms, branches } = data;
  const attendanceTypes = attendance.byServiceType.map(({ serviceType }) => serviceType);
  const mostAttendedType = attendance.byServiceType.filter(type => type.completedServices > 0).reduce<(typeof attendance.byServiceType)[number] | null>((best, type) => {
    const average = type.physicalCheckIns / type.completedServices;
    const bestAverage = best ? best.physicalCheckIns / best.completedServices : -1;
    return average > bestAverage || (average === bestAverage && best && type.serviceType.localeCompare(best.serviceType) < 0) ? type : best;
  }, null);
  const status = memberStatusSnapshot(data, statusHistory);
  const statusTotal = memberStatusTotal(status);
  const activePercent = statusTotal !== null && statusTotal > 0 && status.active !== null ? formatReportPercent(status.active / statusTotal * 100) : undefined;
  const priorDate = new Date(Date.parse(`${data.range.from}T00:00:00Z`) - 86400000).toISOString().slice(0,10);
  const priorStatus = previousStatusHistory?.points.find(point => point.asOfDate === priorDate);
  const compare = (current: number | string | null, prior: number | string | null | undefined): ReportComparison => ({ current, previous: prior ?? null });
  const comparisons: Record<string, ReportComparison> = {
    "Active Members": compare(status.active, priorStatus?.active),
    "Inactive Members": compare(status.inactive, priorStatus?.inactive),
    "Completed Services": compare(attendance.completedServices, previous?.attendance.completedServices),
    "Avg Attendance / Service": compare(attendance.averagePerService, previous?.attendance.averagePerService),
    "Physical Check-ins": compare(attendance.physicalCheckIns, previous?.attendance.physicalCheckIns),
    "Unique Attendees": compare(attendance.uniqueMembers, previous?.attendance.uniqueMembers),
    "Follow-ups in Period": compare(followUps.total, previous?.followUps.total),
    "Unique Members Followed Up": compare(followUps.uniqueMembers, previous?.followUps.uniqueMembers),
    "Total Contributions": compare(contributions.totalAmount, previous?.contributions.totalAmount),
    "Average Contribution": compare(contributions.averageAmount, previous?.contributions.averageAmount),
    "Baptisms in Period": compare(baptisms.total, previous?.baptisms.total),
    "Water Baptisms": compare(baptisms.water, previous?.baptisms.water),
    "Holy Ghost Baptisms": compare(baptisms.holyGhost, previous?.baptisms.holyGhost),
  };
  const currentDate = formatReportDate(data.asOfDate);
  const multiple = branches.length > 1;
  const periodLabels = (points: { periodStart: string }[]) => points.map((point) => formatReportDate(point.periodStart));
  const branchCharts = (build: (row: (typeof branches)[number]) => BranchChartData) =>
    (allBranches ?? multiple) ? branches.map(row => ({ id: row.branch.id, name: row.branch.name, ...build(row) })) : [];
  const pointsChart = (points: { periodStart: string; value: number }[], label: string) => ({
    labels: periodLabels(points), series: [{ label, values: points.map(point => point.value) }],
  });
  const lazyBranches = branchCharts(() => ({ labels: [], series: [] }));
  const attendanceByType = (metrics: typeof attendance) => metrics.byServiceType.map(point => ({
    label: formatServiceType(point.serviceType, serviceTypeNames), attendance: point.physicalCheckIns, completedServices: point.completedServices,
  }));
  const attendanceSeries = (metrics: typeof attendance) => {
    const byType = new Map((metrics.trendByServiceType ?? []).map(point => [JSON.stringify([point.serviceType, point.periodStart]), point.physicalCheckIns]));
    return [
      { label: "Total", values: metrics.trend.map(point => point.physicalCheckIns) },
      ...(metrics.trendByServiceType ? attendanceTypes.map(type => ({
        label: formatServiceType(type, serviceTypeNames),
        values: metrics.trend.map(point => byType.get(JSON.stringify([type, point.periodStart])) ?? 0),
      })) : []),
    ];
  };
  const contributionTypes = contributions.byContributionType.map(point => point.contributionType);
  const typeSeries = (values: Map<string, string>[]) => contributionTypes.map((type, index) => ({
    label: formatContributionType(type), color: CHART_COLORS[1 + index % (CHART_COLORS.length - 1)],
    values: values.map(row => row.get(type) ?? "0.00"),
  }));
  function amountsByType<Key extends "periodStart" | "paymentMethod">(
    points: (Record<Key, string> & { contributionType: string; totalAmount: string })[],
    key: Key,
  ) {
    const amounts = new Map<string, Map<string, string>>();
    for (const point of points) {
      const category = amounts.get(point[key]) ?? new Map<string, string>();
      category.set(point.contributionType, point.totalAmount);
      amounts.set(point[key], category);
    }
    return amounts;
  }
  const trendChart = (metrics: typeof contributions) => {
    const amounts = metrics.trendByType && amountsByType(metrics.trendByType, "periodStart");
    return { labels: periodLabels(metrics.trend), series: [
      { label: "Total", values: metrics.trend.map(point => point.totalAmount) },
      ...(amounts ? typeSeries(metrics.trend.map(({ periodStart }) => amounts.get(periodStart) ?? new Map())) : []),
    ] };
  };
  const paymentMethods = contributions.byPaymentMethod.map(point => point.paymentMethod);
  const typeChart = (metrics: typeof contributions) => {
    const amounts = metrics.byPaymentAndType && amountsByType(metrics.byPaymentAndType, "paymentMethod");
    return {
      labels: metrics.byContributionType.map(point => formatContributionType(point.contributionType)),
      series: amounts && paymentMethods.length
        ? paymentMethods.map((method, index) => ({
          label: formatPaymentMethod(method), color: CHART_COLORS[index % CHART_COLORS.length],
          values: metrics.byContributionType.map(({ contributionType }) => amounts.get(method)?.get(contributionType) ?? "0.00"),
        }))
        : [{ label: "Contributions", values: metrics.byContributionType.map(point => point.totalAmount) }],
    };
  };
  const contributorChart = {
    labels: ["Member", "Visitor", "Anonymous"],
    series: [{ label: "Contributions", values: contributorTotals
      ? [contributorTotals.member, contributorTotals.visitor, contributorTotals.anonymous] : [null, null, null] }],
  };
  return <div className="min-w-0 space-y-7 tabular-nums">
    <div className={dashboardOverviewGrid} aria-label="Dashboard overview">
      <MembershipOverviewCard overview={data} previous={previous} statusHistory={statusHistory} previousStatusHistory={previousStatusHistory} departures={migration?.totals.departures ?? null} />
      <div className={dashboardSecondaryGrid}>
      {[
        { label: "Completed Services", value: count(attendance.completedServices) },
        { label: "Avg Attendance / Service", value: count(attendance.averagePerService) },
        { label: "Members Needing Follow-up", value: count(inactivity.needsFollowUpMembers) },
        { label: "Total Contributions", value: formatReportMoney(contributions.totalAmount), money: true },
      ].map(({ label, value, money }) => {
        const figureClass = `min-w-0 flex-1 font-semibold leading-none tracking-tight tabular-nums text-[#203264] ${value === "Unavailable" ? "text-lg" : "text-2xl sm:text-3xl xl:text-4xl 2xl:text-5xl"}`;
        return <Card key={label} className="min-w-0"><CardContent className={dashboardSecondaryCardBody}>
          <h2 className={dashboardKpiLabelClass}>{label}</h2>
          <div className="mt-1 flex min-w-0 flex-col gap-1 lg:flex-row lg:items-center lg:justify-between lg:gap-3">
            {money && value !== "Unavailable" ? <ReportMoneyMetric className={figureClass} value={value} /> : <AnimatedNumber as="p" className={`break-words ${figureClass}`} value={value} />}
            {comparisons[label] && <ReportComparisonTicker comparison={comparisons[label]} className="mt-0 text-base lg:max-w-[45%] lg:shrink-0 lg:justify-end lg:text-right" />}
          </div>
        </CardContent></Card>;
      })}
      </div>
    </div>

    <ReportDashboardGroups initialTab={initialTab} groups={[
{ id: "membership", label: "Membership", content: (
<Section id="membership" title="Membership">
      <Stats comparisons={comparisons} items={[
        { label: "Non-archived Members", value: count(membership.nonArchivedMembers) },
        { label: "Active Members", value: count(status.active) },
        { label: "Inactive Members", value: count(status.inactive) },
        { label: "Archived Members", value: count(membership.archivedMembers) },
      ]} />
      <div className={membershipChartsGrid}>
        <ScopedReportChart title="Member Status Distribution" branches={lazyBranches} loadBranchAction={loadChartBranch.bind(null, "status-distribution", data.range, data.grouping)} appearance="sparkline" kind="doughnut" cutout="62%" plotHeight={membershipPlotHeight.distribution}
          className="flex flex-col [&>div:last-child]:flex [&>div:last-child]:flex-1 [&>div:last-child]:flex-col [&>div:last-child]:justify-between"
          description={`As of ${formatReportDate(status.date)}.`}
          labels={["Active Members", "Inactive Members"]} categoryColors={CHART_COLORS.slice(0, 2)} valueUnit="members"
          centerLabel="Active members" centerValue={activePercent}
          series={[{ label: "Members", values: status.active !== null && status.inactive !== null ? [status.active, status.inactive] : [null, null] }]}
          emptyMessage={status.active === null || status.inactive === null ? "Member status counts are unavailable for this date." : "No active or inactive members in the selected branches."} />
        <div className="grid min-w-0 gap-3">
        <ScopedReportChart title="Member Registrations" branches={branchCharts(row => pointsChart(row.membership.recordCreationTrend, "Registrations"))} appearance="sparkline" compactHeader plotHeight={membershipPlotHeight.registrations} labels={periodLabels(membership.recordCreationTrend)}
          series={[{ label: "Registrations", values: membership.recordCreationTrend.map((point) => point.value) }]} kind="line" emptyMessage="No members registered in this period." />
      {statusHistory ? <ScopedReportChart title="Active and Inactive Members" branches={lazyBranches} loadBranchAction={loadChartBranch.bind(null, "status-trend", data.range, data.grouping)} appearance="sparkline" kind="line" showZeroData compact compactHeader plotHeight={membershipPlotHeight.status}
        labels={statusHistory.points.map(point => formatReportDate(point.asOfDate))}
        series={[{ label: "Active Members", values: statusHistory.points.map(point => point.active) }, { label: "Inactive Members", values: statusHistory.points.map(point => point.inactive) }]}
        emptyMessage="No tracked member status counts are available in this period. Choose a date range that includes the tracking start date." />
        : <FeedbackMessage>Member status history could not be loaded. Try applying the filters again.</FeedbackMessage>}
        </div>
      </div>
    </Section>
) },
{ id: "departments", label: "Departments", content: (
<Section id="departments" title="Departments">
        {departmentCounts ? <ScopedReportChart title="Members by Department" branches={lazyBranches} loadBranchAction={loadChartBranch.bind(null, "departments", data.range, data.grouping)} appearance="sparkline" kind="bar" horizontal compactHeader
          plotHeight={Math.min(320, Math.max(160, departmentCounts.length * 30))}
          description={`Current department assignments; registered by ${formatReportDate(data.range.to)}.`}
          labels={departmentCounts.map(department => department.name)} valueUnit="members"
          series={[{ label: "Members", values: departmentCounts.map(department => department.count), color: "#5D94E8" }]}
          emptyMessage="No members assigned to departments in the selected branches." />
          : <FeedbackMessage>Department member counts could not be loaded. Try applying the filters again.</FeedbackMessage>}
</Section>
) },
{ id: "attendance", label: "Attendance", content: (
<Section id="attendance" title="Attendance">
      <Stats comparisons={comparisons} items={[
        { label: "Completed Services", value: count(attendance.completedServices) },
        { label: "Unique Attendees", value: count(attendance.uniqueMembers) },
        { label: "Most Attended Service Type", animate: false, value: mostAttendedType ? formatServiceType(mostAttendedType.serviceType, serviceTypeNames) : "No completed services", detail: mostAttendedType ? { value: count(mostAttendedType.physicalCheckIns / mostAttendedType.completedServices), label: "avg attendees/service" } : undefined },
        { label: "Most Attended Service", animate: false, value: mostAttendedService?.name ?? (mostAttendedService === null ? "No completed services" : "Unavailable"), detail: mostAttendedService ? { value: count(mostAttendedService.attendees), label: mostAttendedService.attendees === 1 ? "attendee" : "attendees" } : undefined },
      ]} />
      <div className={dashboardChartGrid}>
        <ScopedReportChart title="Recorded First Attendances" branches={branchCharts(row => pointsChart(row.membership.firstAttendanceTrend, "First Attendances"))} appearance="sparkline" compactHeader plotHeight={160} labels={periodLabels(membership.firstAttendanceTrend)}
          series={[{ label: "First Attendances", values: membership.firstAttendanceTrend.map((point) => point.value) }]} kind="line" emptyMessage="No first-attendance dates were recorded in this period." />
        <ScopedReportChart title="Attendance Trend" appearance="sparkline" compactHeader plotHeight={160} labels={periodLabels(attendance.trend)} kind="line"
          series={attendanceSeries(attendance)} branches={branchCharts(row => ({ labels: periodLabels(row.attendance.trend), series: attendanceSeries(row.attendance) }))}
          emptyMessage="No physical attendance was recorded at completed services in this period." />
        <ServiceTypeAttendanceChart types={attendanceByType(attendance)} branches={(allBranches ?? multiple) ? branches.map(row => ({ id: row.branch.id, name: row.branch.name, types: attendanceByType(row.attendance) })) : []} />
        {multiple && <ReportChart title="Attendance by Branch" appearance="sparkline" compactHeader labels={branches.map((row) => row.branch.name)} horizontal stacked
          series={attendanceTypes.map(type => ({
            label: formatServiceType(type, serviceTypeNames),
            values: branches.map(row => row.attendance.byServiceType.find(point => point.serviceType === type)?.physicalCheckIns ?? 0),
          }))} emptyMessage="No physical attendance was recorded in these branches during this period." />}
      </div>
    </Section>
) },
{ id: "migrations", label: "Migration Analytics", content: (
<Section id="migrations" title="Migration Analytics">
  {migrationRecordsHref && <Link preserveContext href={migrationRecordsHref} className="inline-flex text-sm font-medium text-[#365FA6] hover:underline">View movement records</Link>}
  {migration ? <MigrationAnalyticsPanel data={migration} range={data.range} grouping={data.grouping} headingLevel={3} /> : <FeedbackMessage>Migration analytics could not be loaded. Try applying the filters again.</FeedbackMessage>}
</Section>
) },
{ id: "inactivity", label: "Inactivity", content: (
<Section id="inactivity" title="Attendance Follow-up Flags" current={currentDate}>
      <Stats comparisons={comparisons} items={[
        { label: "Monitoring", value: count(inactivity.monitoringMembers) }, { label: "Needs Follow-up", value: count(inactivity.needsFollowUpMembers) },
        { label: "Unknown", value: count(inactivity.unknownMembers) },
        { label: "Needs Follow-up Among Calculable Members", value: formatReportPercent(inactivity.needsFollowUpPercent) },
        { label: "Approaching Threshold", value: count(inactivity.approachingFollowUpThreshold) },
        { label: "Average Absent-week Streak", value: count(inactivity.averageConsecutiveAbsentWeeks) },
      ]} />
      <ScopedReportChart title="Current Attendance Flag"
        branches={branchCharts(row => ({labels:["Monitoring","Needs Follow-up","Unknown"],unavailable:!row.inactivity,series:[{label:"Members",values:row.inactivity ? [row.inactivity.monitoringMembers,row.inactivity.needsFollowUpMembers,row.inactivity.unknownMembers] : [null,null,null]}]}))} appearance="sparkline" compactHeader labels={["Monitoring", "Needs Follow-up", "Unknown"]} horizontal
        series={[{ label: "Members", values: [inactivity.monitoringMembers, inactivity.needsFollowUpMembers, inactivity.unknownMembers] }]}
        emptyMessage="There are no current monitoring members in the selected active branches." />
    </Section>
) },
{ id: "follow-ups", label: "Follow-ups", content: (
<Section id="follow-ups" title="Follow-ups">
      <Stats comparisons={comparisons} items={[
        { label: "Follow-ups in Period", value: count(followUps.total) }, { label: "Unique Members Followed Up", value: count(followUps.uniqueMembers) },
        { label: "Needs Follow-up · Current", value: count(followUps.latestNeedsFollowUpMembers) },
        { label: "Overdue Next Follow-ups · Current", value: count(followUps.overdueLatestNextFollowUps) },
      ]} />
      <div className={dashboardChartGrid}>
        <ScopedReportChart title="Follow-ups by Outcome" branches={branchCharts(row => ({labels: row.followUps.byOutcome.map(point => OUTCOME_LABELS[point.outcome as FollowUpOutcome] ?? point.outcome), series: [{label: "Follow-ups", values: row.followUps.byOutcome.map(point => point.count)}]}))} appearance="sparkline" compactHeader labels={followUps.byOutcome.map((point) => OUTCOME_LABELS[point.outcome as FollowUpOutcome] ?? point.outcome)} horizontal
          series={[{ label: "Follow-ups", values: followUps.byOutcome.map((point) => point.count) }]} emptyMessage="No follow-up outcomes were recorded in this period." />
        <ScopedReportChart title="Follow-ups by Method" branches={branchCharts(row => ({labels: row.followUps.byMethod.map(point => METHOD_LABELS[point.method as FollowUpMethod] ?? point.method), series: [{label: "Follow-ups", values: row.followUps.byMethod.map(point => point.count)}]}))} appearance="sparkline" compactHeader labels={followUps.byMethod.map((point) => METHOD_LABELS[point.method as FollowUpMethod] ?? point.method)} horizontal
          series={[{ label: "Follow-ups", values: followUps.byMethod.map((point) => point.count) }]} emptyMessage="No follow-up methods were recorded in this period." />
        <ScopedReportChart title="Follow-up Trend"
          branches={branchCharts(row => ({labels:periodLabels(row.followUps.trend),series:[{label:"Follow-ups",values:row.followUps.trend.map(point => point.value)}]}))} appearance="sparkline" compactHeader labels={periodLabels(followUps.trend)} kind="line" plotHeight={160}
          series={[{ label: "Follow-ups", values: followUps.trend.map((point) => point.value) }]} emptyMessage="No follow-ups were recorded in this period." />
      </div>
    </Section>
) },
{ id: "contributions", label: "Contributions", content: (
<Section id="contributions" title="Contributions">
      <Stats comparisons={comparisons} items={[
        { label: "Total Contributions", value: formatReportMoney(contributions.totalAmount), money: true, breakdown: [
          { label: "Member", value: contributorTotals ? formatReportMoney(contributorTotals.member) : "Unavailable" },
          { label: "Visitor", value: contributorTotals ? formatReportMoney(contributorTotals.visitor) : "Unavailable" },
          { label: "Anonymous", value: contributorTotals ? formatReportMoney(contributorTotals.anonymous) : "Unavailable" },
        ] },
        { label: "Average Contribution", value: formatReportMoney(contributions.averageAmount), money: true, breakdown: [
          { label: "Member", value: formatReportMoney(contributorAverages?.member ?? null) },
          { label: "Visitor", value: formatReportMoney(contributorAverages?.visitor ?? null) },
          { label: "Anonymous", value: formatReportMoney(contributorAverages?.anonymous ?? null) },
        ] },
      ]} />
      <div className={dashboardChartGrid}>
        <ScopedReportChart title="Contribution Trend" appearance="sparkline" compactHeader money kind="line" plotHeight={160}
          {...trendChart(contributions)} branches={branchCharts(row => trendChart(row.contributions))}
          emptyMessage="No contributions were recorded in this period." />
        <ScopedReportChart title="Contributions by Type" appearance="sparkline" compactHeader money horizontal stacked
          {...typeChart(contributions)} branches={branchCharts(row => typeChart(row.contributions))}
          emptyMessage="There are no contribution types to compare in this period." />
        <ScopedReportChart title="Contributions by Contributor Type" appearance="sparkline" compactHeader money kind="bar" horizontal
          {...contributorChart} categoryColors={CHART_COLORS.slice(0, 3)} branches={lazyBranches}
          loadBranchAction={loadChartBranch.bind(null, "contributor-types", data.range, data.grouping)}
          emptyMessage={contributorTotals ? "No contributions were recorded in this period." : "Contributor totals could not be loaded."} />
        {multiple && <ReportChart title="Contributions by Branch" appearance="sparkline" compactHeader labels={branches.map(row => row.branch.name)} money horizontal stacked
          series={contributionTypes.length ? typeSeries(branches.map(row => new Map(row.contributions.byContributionType.map(point => [point.contributionType, point.totalAmount]))))
            : [{ label: "Contributions", values: branches.map(row => row.contributions.totalAmount) }]} emptyMessage="No contributions were recorded in these branches during this period." />}
      </div>
    </Section>
) },
{ id: "baptisms", label: "Baptisms", content: (
<Section id="baptisms" title="Baptisms">
      <Stats comparisons={comparisons} items={[
        { label: "Baptisms in Period", value: count(baptisms.total) }, { label: "Water Baptisms", value: count(baptisms.water) },
        { label: "Holy Ghost Baptisms", value: count(baptisms.holyGhost) }, { label: "Undated Baptism Records", value: count(baptisms.undatedRecords) },
      ]} />
      <div className={dashboardChartGrid}>
        <ScopedReportChart title="Baptism Trend" allowSeriesSelection
          branches={branchCharts(row => ({labels:periodLabels(row.baptisms.trend),series:[{label:"Water",values:row.baptisms.trend.map(point => point.water)},{label:"Holy Ghost",color:HOLY_GHOST_COLOR,values:row.baptisms.trend.map(point => point.holyGhost)}]}))} appearance="sparkline" compactHeader labels={periodLabels(baptisms.trend)} kind="line" plotHeight={160}
          series={[{ label: "Water", values: baptisms.trend.map((point) => point.water) }, { label: "Holy Ghost", color: HOLY_GHOST_COLOR, values: baptisms.trend.map((point) => point.holyGhost) }]} emptyMessage="No dated baptisms were recorded in this period." />
        <ScopedReportChart title="Water vs Holy Ghost" branches={branchCharts(row => ({labels: ["Water", "Holy Ghost"], series: [{label: "Baptisms", values: [row.baptisms.water, row.baptisms.holyGhost]}]}))} categoryColors={["#5D94E8", HOLY_GHOST_COLOR]} appearance="sparkline" compactHeader labels={["Water", "Holy Ghost"]} horizontal
          series={[{ label: "Baptisms", values: [baptisms.water, baptisms.holyGhost] }]} emptyMessage="No dated baptisms are available to compare in this period." />
        {multiple && <ScopedReportChart title="Baptisms by Branch" allowSeriesSelection appearance="sparkline" compactHeader labels={branches.map((row) => row.branch.name)} horizontal
          series={[{ label: "Water", values: branches.map((row) => row.baptisms.water) }, { label: "Holy Ghost", color: HOLY_GHOST_COLOR, values: branches.map((row) => row.baptisms.holyGhost) }]} emptyMessage="No dated baptisms were recorded in these branches during this period." />}
      </div>
    </Section>
) },
...(multiple ? [{ id: "branches", label: "Branch Comparison", content: (
<Section id="branches" title="Branch Comparison" description="Members and attendance follow-up flags are current; service, follow-up, contribution, and dated baptism metrics cover the selected period. Unique attendees across branches are not additive.">
      <Table><caption className="sr-only">Accessible branch comparison</caption><TableHeader><TableRow>
        {["Branch", "Members", "Completed Services", "Avg Attendance / Service", "Needs Follow-up", "Follow-ups", "Contributions", "Water Baptisms", "Holy Ghost Baptisms"].map((label, index) => <TableHead key={label} scope="col" className={index ? "text-right" : ""}>{label}</TableHead>)}
      </TableRow></TableHeader><TableBody>{branches.map((row) => <TableRow key={row.branch.id}>
        <TableHead scope="row" className="normal-case tracking-normal"><span className="font-medium text-slate-900">{row.branch.name}</span>{!row.branch.isActive && <span className="ml-2 text-xs text-slate-500">Inactive branch</span>}</TableHead>
        {[
          count(row.membership.nonArchivedMembers), count(row.attendance.completedServices), count(row.attendance.averagePerService),
          row.inactivity ? count(row.inactivity.needsFollowUpMembers) : "Unavailable", count(row.followUps.total), formatReportMoney(row.contributions.totalAmount), count(row.baptisms.water), count(row.baptisms.holyGhost),
        ].map((value, index) => <TableCell key={index} className="whitespace-nowrap text-right tabular-nums">{value}</TableCell>)}
      </TableRow>)}</TableBody></Table>
    </Section>
) }] : [])
    ]} />
  </div>;
}
