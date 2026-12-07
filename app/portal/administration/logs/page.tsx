import { Suspense } from "react";
import { ArrowDown, ArrowUp, ChevronsUpDown, ListFilter } from "lucide-react";
import Link from "@/components/ui/intent-link";
import { requirePermission } from "@/lib/permissions-server";
import { manilaDate } from "@/lib/inactivity/calculate";
import { getPortalBranchId } from "@/lib/portal-branch-server";
import { loadSystemActivity } from "@/lib/activity/read";
import { ACTIVITY_ACTIONS, activityFilters, activityLabel, activityUrl, type ActivityFilters } from "@/lib/activity/filters";
import { BranchCard } from "@/components/ui/branch-card";
import { PageContainer } from "@/components/ui/page-container";
import { PageHeader } from "@/components/ui/page-header";
import { TableToolbar, SearchInput } from "@/components/ui/table-toolbar";
import { PageBranchFilter } from "@/components/ui/page-branch-filter";
import { TableFilters } from "@/components/ui/table-filters";
import { Select } from "@/components/ui/select";
import { FormField } from "@/components/ui/form-field";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { FeedbackMessage } from "@/components/ui/feedback-message";
import { EmptyState } from "@/components/ui/empty-state";
import { StatusBadge } from "@/components/ui/status-badge";
import Loading from "./loading";
import { ActivityLog } from "./ActivityLog";
import { logColumns, logWorkspace } from "./layout-styles";
import { loadMoreActivity } from "./actions";

type Props = { searchParams: Promise<Record<string, string | string[] | undefined>> };
const path = "/portal/administration/logs";
const columns = [
  { key: "when", label: "Timestamp" },
  { key: "activity", label: "Event" },
  { key: "actor", label: "User" },
  { key: "branch", label: "Branch" },
];

export default function SystemLogsPage(props: Props) {
  return <Suspense fallback={<Loading />}><Content {...props} /></Suspense>;
}

async function Content({ searchParams }: Props) {
  await requirePermission("administration.logs.view");
  let filters: ActivityFilters;
  try {
    filters = activityFilters(await searchParams, manilaDate(new Date()));
  } catch {
    return <PageContainer>
      <PageHeader inTopBar title="System Activity" backHref="/portal/administration" backLabel="Back to Administration" />
      <BranchCard />
      <FeedbackMessage>Choose valid activity dates and filters.</FeedbackMessage>
      <Button asChild><Link href={path}>Reset filters</Link></Button>
    </PageContainer>;
  }

  const showBranch = !(await getPortalBranchId());
  if (filters.sort.startsWith("source_") || (!showBranch && filters.sort.startsWith("branch_"))) {
    filters = { ...filters, sort: "newest" };
  }
  filters = { ...filters, page: 1 };
  const data = await loadSystemActivity(filters);
  const branchFilter = showBranch ? filters.branch : undefined;
  const filterCount = Number(Boolean(branchFilter)) + Number(filters.source !== "all") + Number(filters.action !== "all");
  const grid = logColumns(showBranch);

  return (
    <PageContainer className="h-full min-h-0">
      <PageHeader inTopBar title="System Activity" backHref="/portal/administration" backLabel="Back to Administration" />
      <div className={logWorkspace}>
        <BranchCard range={{ from: filters.from, to: filters.to, controls: (
          <form action={path} method="get" className="space-y-3">
            <input type="hidden" name="branch" value={branchFilter ?? ""} />
            <input type="hidden" name="source" value={filters.source} />
            <input type="hidden" name="search" value={filters.search} />
            <input type="hidden" name="action" value={filters.action} />
            <input type="hidden" name="sort" value={filters.sort} />
            <FormField label="From" htmlFor="logs-from"><Input id="logs-from" name="from" type="date" required defaultValue={filters.from} max={filters.to} /></FormField>
            <FormField label="To" htmlFor="logs-to"><Input id="logs-to" name="to" type="date" required defaultValue={filters.to} min={filters.from} /></FormField>
            <Button type="submit" size="sm">Apply dates</Button>
          </form>
        ) }} />

        <form action={path} method="get">
          <input type="hidden" name="from" value={filters.from} />
          <input type="hidden" name="to" value={filters.to} />
          <input type="hidden" name="sort" value={filters.sort} />
          <TableToolbar>
            <SearchInput name="search" defaultValue={filters.search} placeholder="Search users or events..." aria-label="Search system activity" />
            <TableFilters activeCount={filterCount}>
              <PageBranchFilter name="branch" defaultValue={branchFilter} />
              <FormField label="Source" htmlFor="logs-source">
                <Select id="logs-source" name="source" defaultValue={filters.source}>
                  <option value="all">All activity</option>
                  <option value="application">Application activity</option>
                  <option value="database">Record changes</option>
                  <option value="sample">Sample activity</option>
                </Select>
              </FormField>
              <FormField label="Activity" htmlFor="logs-action">
                <Select id="logs-action" name="action" defaultValue={filters.action}>
                  {ACTIVITY_ACTIONS.map(action => <option key={action} value={action}>{action === "all" ? "All actions" : activityLabel(action, "").trim()}</option>)}
                </Select>
              </FormField>
              <Button type="submit" size="sm">Apply filters</Button>
            </TableFilters>
            {(filterCount > 0 || filters.search) && <Button asChild variant="ghost" size="sm">
              <Link href={activityUrl({ ...filters, branch: undefined, search: "", source: "all", action: "all" }, 1)}>Clear filters</Link>
            </Button>}
          </TableToolbar>
        </form>

        {data.rows.length ? (
          <ActivityLog key={JSON.stringify(filters)} initial={data} loadMore={loadMoreActivity.bind(null, filters)}
            showBranch={showBranch} grid={grid} header={
              <nav aria-label="Sort log entries" className={`flex flex-wrap items-center gap-x-3 gap-y-2 border-b border-slate-200 bg-slate-50 px-4 py-2 sm:grid ${grid}`}>
                {columns.filter(column => showBranch || column.key !== "branch").map(({ key, label }) => {
                  const direction = filters.sort === `${key}_asc` ? "ascending"
                    : filters.sort === `${key}_desc` || (key === "when" && filters.sort === "newest") ? "descending" : null;
                  const Icon = direction === "ascending" ? ArrowUp : direction === "descending" ? ArrowDown : ChevronsUpDown;
                  return <Link key={key} href={activityUrl({ ...filters, sort: `${key}_${direction === "ascending" ? "desc" : "asc"}` }, 1)}
                    aria-label={`Sort by ${label}${direction ? `, currently ${direction}` : ""}`}
                    className={`inline-flex items-center gap-1.5 text-xs hover:text-[#203264] ${direction ? "font-semibold text-[#203264]" : "font-medium text-slate-600"}`}>
                    {label}<Icon className="size-3" aria-hidden="true" />
                  </Link>;
                })}
              </nav>
            } />
        ) : <div className="min-h-0 overflow-auto">
          <EmptyState icon={<ListFilter className="size-5" />} title="No matching activity" />
        </div>}
      </div>
    </PageContainer>
  );
}
