import { getPortalBranchId } from "@/lib/portal-branch-server";
import { DashboardSkeleton } from "./DashboardSkeleton";
import { Suspense } from "react";
import { redirect } from "next/navigation";
import { CircleAlert } from "lucide-react";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { PageContainer } from "@/components/ui/page-container";
import { PageHeader } from "@/components/ui/page-header";
import { analyticsToday, validAnalyticsDate, resolveAnalyticsDateRange } from "@/lib/analytics/date-range";
import { getAnalyticsBranchOptions, getAnalyticsOverviewPair, getMemberStatusHistory, getMostAttendedService, getDepartmentMemberCounts, getContributionContributorSummary, getAnalyticsStartDate } from "@/lib/analytics/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { getMigrationAnalytics, type MigrationAnalytics } from "@/lib/member-migrations/server";
import type { AnalyticsOverview, MemberStatusHistory, MostAttendedService, DepartmentMemberCount, ContributorTotals, ContributorAverages } from "@/lib/analytics/types";
import { parseReportFilters, reportFilterUrl, type ReportSearchParams } from "./filters";
import ReportsDashboard from "./ReportsDashboard";
import ReportsView from "./ReportsView";
import DashboardBranchOverview from "./DashboardBranchOverview";
import { getDashboardServiceOverview } from "@/lib/dashboard-services";

export const metadata = { title: "Dashboard | UPC Connect" };
// Generate AI Insights may retry the provider (lib/ai/retry.ts); allow up to 60 seconds.
export const maxDuration = 60;

type PageProps = { searchParams: Promise<ReportSearchParams> };
export default function ReportsPage(props: PageProps) {
  return <Suspense fallback={<DashboardSkeleton />}><ReportsContent {...props} /></Suspense>;
}

async function ReportsContent({ searchParams }: PageProps) {
  return DashboardContent({ searchParams: await searchParams });
}

async function DashboardContent({ searchParams }: { searchParams: ReportSearchParams }) {
  // This read requires reports.view before accessing request filters or branch metadata.
  // Its request-scoped context is reused by getAnalyticsOverview below.
  const branches = await getAnalyticsBranchOptions();
  const portalBranch = await getPortalBranchId();
  const effectiveParams: ReportSearchParams = {...searchParams, branch: portalBranch ?? searchParams.branch};
  let allTimeFrom: string | null = null;
  if (effectiveParams.range === "all_time" && (!effectiveParams.branch || (typeof effectiveParams.branch === "string" && branches.some(branch => branch.id === effectiveParams.branch)))) {
    try { allTimeFrom = await getAnalyticsStartDate(typeof effectiveParams.branch === "string" ? effectiveParams.branch : undefined); }
    catch { /* The filter parser presents an unavailable range instead of inventing a start date. */ }
  }
  const parsed = parseReportFilters(effectiveParams, analyticsToday(new Date()), allTimeFrom);
  const initialTab = typeof searchParams.tab === "string" ? searchParams.tab : undefined;
  if (parsed.request?.branchId && !branches.some((branch) => branch.id === parsed.request?.branchId)) redirect("/access-denied");
  const branchOverview = await getDashboardServiceOverview(undefined, parsed.request?.branchId);
  let departmentCounts: DepartmentMemberCount[] | null = null;
  let contributorTotals: ContributorTotals | null = null;
  let contributorAverages: ContributorAverages | null = null;
  let overview: AnalyticsOverview | null = null;
  let previous: AnalyticsOverview | null = null;
  let migration: MigrationAnalytics | null = null;
  let statusHistory: MemberStatusHistory | null = null;
  let mostAttendedService: MostAttendedService | null | undefined;
  let previousStatusHistory: MemberStatusHistory | null = null;
  let serviceTypeNames: Record<string, string> = {};
  let loadFailed = false;
  if (parsed.request && branches.length) {
    const range = resolveAnalyticsDateRange(parsed.request.range, analyticsToday(new Date()));
    const start = Date.parse(`${range.from}T00:00:00Z`);
    const duration = Date.parse(`${range.to}T00:00:00Z`) - start + 86400000;
    const from = new Date(start - duration).toISOString().slice(0, 10);
    const to = new Date(start - 86400000).toISOString().slice(0, 10);
    const comparison = getAnalyticsOverviewPair(parsed.request, parsed.values.preset !== "all_time" && validAnalyticsDate(from) && validAnalyticsDate(to)
      ? { ...parsed.request, range: { preset: "custom", from, to } } : null);
    const [comparisonResult, typesResult, migrationResult, statusResult, previousStatusResult, mostAttendedResult, departmentsResult, contributorsResult] = await Promise.allSettled([
      comparison,
      createAdminClient().from("service_types").select("key,name"),
      getMigrationAnalytics({ ...parsed.request, range: { preset: "custom", from: range.from, to: range.to } }),
      getMemberStatusHistory(parsed.request),
      parsed.values.preset !== "all_time" && validAnalyticsDate(from) && validAnalyticsDate(to) ? getMemberStatusHistory({ ...parsed.request, range: { preset: "custom", from, to } }) : Promise.resolve(null),
      getMostAttendedService(parsed.request),
      getDepartmentMemberCounts(parsed.request),
      getContributionContributorSummary(parsed.request),
    ]);
    const [currentResult, previousResult] = comparisonResult.status === "fulfilled" ? comparisonResult.value : [];
    if (currentResult?.status === "fulfilled") overview = currentResult.value;
    else loadFailed = true;
    if (previousResult?.status === "fulfilled") previous = previousResult.value;
    if (typesResult.status === "fulfilled") serviceTypeNames = Object.fromEntries((typesResult.value.data ?? []).map(row => [row.key, row.name]));
    if (migrationResult.status === "fulfilled") migration = migrationResult.value;
    if (departmentsResult.status === "fulfilled") departmentCounts = departmentsResult.value;
    if (contributorsResult.status === "fulfilled") {
      contributorTotals = contributorsResult.value.totals;
      contributorAverages = contributorsResult.value.averages;
    }
    if (mostAttendedResult.status === "fulfilled") mostAttendedService = mostAttendedResult.value;
    if (statusResult.status === "fulfilled") statusHistory = statusResult.value;
    if (previousStatusResult.status === "fulfilled") previousStatusHistory = previousStatusResult.value;
  }
  return <PageContainer className="min-w-0">
    <PageHeader variant="overview" title="Dashboard"
       />
    <ReportsView key={reportFilterUrl(parsed.values, initialTab)} branches={branches} values={parsed.values} showBranchFilter={!portalBranch}
      branchOverview={<DashboardBranchOverview overview={branchOverview} serviceTypeNames={serviceTypeNames} showReports={Boolean(overview && parsed.request)} />}
      insightFilters={overview && parsed.request ? {
        ...(parsed.request.branchId ? { branchId: parsed.request.branchId } : {}),
        range: { preset: "custom", from: overview.range.from, to: overview.range.to }, grouping: overview.grouping,
      } : null}>
    {parsed.error ? <div role="alert" className="rounded-2xl border border-amber-200 bg-amber-50 p-5 text-sm text-amber-900">
      <p className="font-semibold">Check your dashboard filters</p><p className="mt-1">{parsed.error}</p>
    </div> : loadFailed ? <div role="alert" className="rounded-2xl border border-red-200 bg-white p-6">
      <div className="flex items-center gap-2 font-semibold text-red-700"><CircleAlert className="h-5 w-5" aria-hidden="true" />Dashboard could not be loaded</div>
      <p className="mt-2 text-sm text-slate-600">Your data could not be retrieved. Try again or choose another filter.</p>
      <Button asChild variant="outline" className="mt-4"><a href={reportFilterUrl(parsed.values, initialTab)}>Try again</a></Button>
    </div> : !branches.length ? <EmptyState title="No branch access" description="Your account has no accessible branches for reporting." /> :
      overview && <ReportsDashboard initialTab={initialTab}
        migrationRecordsHref={branchOverview.canViewMovementRecords ? `/portal/members/migrations?${new URLSearchParams({ from: overview.range.from, to: overview.range.to, ...(parsed.values.branch && { branch: parsed.values.branch }) })}` : undefined}
        allBranches={!parsed.values.branch} contributorTotals={contributorTotals} contributorAverages={contributorAverages} departmentCounts={departmentCounts} overview={overview} previous={previous} serviceTypeNames={serviceTypeNames} migration={migration} mostAttendedService={mostAttendedService} statusHistory={statusHistory} previousStatusHistory={previousStatusHistory} />}
    </ReportsView>
  </PageContainer>;
}
