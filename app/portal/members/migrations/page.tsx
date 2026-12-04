import { BranchCard } from "@/components/ui/branch-card";
import { getPortalBranchId } from "@/lib/portal-branch-server";
import { Suspense } from "react";
import { cacheLife, cacheTag } from "next/cache";
import Link from "@/components/ui/intent-link";
import { PageContainer } from "@/components/ui/page-container";
import { PageHeader } from "@/components/ui/page-header";
import { PageSkeleton } from "@/components/ui/page-skeleton";
import { TableFilters } from "@/components/ui/table-filters";
import { PageBranchFilter } from "@/components/ui/page-branch-filter";
import { TableToolbar, SearchInput } from "@/components/ui/table-toolbar";
import { Select } from "@/components/ui/select";
import { Input } from "@/components/ui/input";
import { FormField } from "@/components/ui/form-field";
import { Button } from "@/components/ui/button";
import { Pagination } from "@/components/ui/pagination";
import { FeedbackMessage } from "@/components/ui/feedback-message";
import { requireMembersPermission } from "../access";
import { getMigrationEvents } from "@/lib/member-migrations/server";
import { hasPermission } from "@/lib/permissions";
import { MigrationHistoryTable } from "../MigrationHistoryTable";

type Search = Record<string,string | string[] | undefined>;
export default function MigrationRecordsPage(props: { searchParams: Promise<Search> }) { return <Suspense fallback={<PageSkeleton kind="table" label="migration records" />}><Content {...props} /></Suspense>; }
async function Content({ searchParams }: { searchParams: Promise<Search> }) { return CachedContent({ searchParams: await searchParams }); }
async function CachedContent({ searchParams }: { searchParams: Search }) {
  "use cache: private";
  cacheLife({ stale: 30 });cacheTag("portal:members");
  const access = await requireMembersPermission("members.view");

  const text = (key: string) => typeof searchParams[key] === "string" ? searchParams[key] as string : "";
  const portalBranch = await getPortalBranchId();
  const filters = { search: text("search").slice(0,100), branch: portalBranch ?? text("branch"), kind: text("kind"), sort:text("sort"), from: text("from"), to: text("to"), page: Number(text("page")) || 1 };
  const analyticsHref = `/portal/reports?${new URLSearchParams({
    tab: "migrations",
    ...(filters.branch && { branch: filters.branch }),
    ...(filters.from && filters.to && { range: "custom", from: filters.from, to: filters.to }),
  })}`;
  let result: Awaited<ReturnType<typeof getMigrationEvents>> | null = null, error = "";
  try { result = await getMigrationEvents(filters); } catch (failure) { error = failure instanceof Error ? failure.message : "Movement records could not be loaded."; }
  function href(page: number) { const query = new URLSearchParams();for (const [key,value] of Object.entries(filters)) if (value && key !== "page") query.set(key,String(value));query.set("page",String(page));return `/portal/members/migrations?${query}`; }
  return <PageContainer>
    <form action="/portal/members/migrations" method="get" className="space-y-3">
      <BranchCard range={{from:filters.from,to:filters.to,controls:(      <div className="grid gap-3 sm:grid-cols-2"><FormField label="From" htmlFor="movement-from"><Input id="movement-from" type="date" name="from" defaultValue={filters.from} /></FormField><FormField label="To" htmlFor="movement-to"><Input id="movement-to" type="date" name="to" defaultValue={filters.to} /></FormField><Button type="submit">Apply filters</Button></div>)}} />
      <PageHeader title="Migration Records" backHref="/portal/members" backLabel="Back to Members" description="Automatically recorded transfers, departures and returns involving your branches. Dates reflect when changes were saved, not historical effective dates."
 />
      <input type="hidden" name="sort" value={filters.sort} />
      <TableToolbar actions={hasPermission(access.permissions,"reports.view") ? <Button variant="outline" asChild><Link preserveContext href={analyticsHref}>Migration Analytics</Link></Button> : undefined}><SearchInput name="search" aria-label="Search movement records by member" placeholder="Search member name at movement..." defaultValue={filters.search} />
        <TableFilters activeCount={Number(Boolean(filters.kind)) + Number(!portalBranch && Boolean(filters.branch))}><PageBranchFilter name="branch" defaultValue={filters.branch} /><Select name="kind" aria-label="Filter movement type" defaultValue={filters.kind}><option value="">All movements</option><option value="transfer">Transfers</option><option value="departure">Departures</option><option value="return">Returns</option></Select>
<Button type="submit">Apply filters</Button></TableFilters>
      <Button variant="ghost" asChild><Link href="/portal/members/migrations">Clear filters</Link></Button>
      </TableToolbar>

    </form>
    {error ? <FeedbackMessage>{error}</FeedbackMessage> : result && <><MigrationHistoryTable rows={result.rows} sort={filters.sort} showMember /><Pagination label="Migration records pagination" page={result.page} pageSize={10} total={result.total} noun="movements" hrefForPage={href} /></>}
  </PageContainer>;
}
