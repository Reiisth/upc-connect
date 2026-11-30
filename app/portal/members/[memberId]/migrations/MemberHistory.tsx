import { memberHistoryNavigation } from "@/lib/member-history-navigation";
import { Suspense } from "react";
import { cacheLife, cacheTag } from "next/cache";
import { PageContainer } from "@/components/ui/page-container";
import { PageHeader } from "@/components/ui/page-header";
import { MemberRecordsPanelSkeleton } from "@/app/portal/members/[memberId]/MemberRecordsSkeleton";
import { PageSkeleton } from "@/components/ui/page-skeleton";
import { Pagination } from "@/components/ui/pagination";
import { EmptyState } from "@/components/ui/empty-state";
import { getMemberMigrationHistory } from "@/lib/member-migrations/server";
import { MigrationHistoryTable } from "../../MigrationHistoryTable";

type Props = { params: Promise<{ memberId: string }>; searchParams: Promise<{ page?: string; sort?:string; returnTo?: string | string[] }> };
type HistoryProps = Props & { embedded?: boolean };
export default function MigrationHistoryPage(props: HistoryProps) { return <Suspense fallback={props.embedded ? <MemberRecordsPanelSkeleton tab="migrations" /> : <PageSkeleton kind="table" label="migration history" />}><Content {...props} /></Suspense>; }
async function Content({ params, searchParams, embedded }: HistoryProps) { const query = await searchParams; return CachedContent({ memberId: (await params).memberId, page: Number(query.page) || 1, sort:typeof query.sort==="string"?query.sort:"", returnTo: query.returnTo, embedded }); }
async function CachedContent({ memberId, page, returnTo, sort, embedded }: { memberId: string; page: number; sort:string; embedded?: boolean; returnTo?: string | string[] }) {
  "use cache: private";
  cacheLife({ stale: 30 });cacheTag("portal:members");
  const navigation = memberHistoryNavigation(memberId, returnTo, "/portal/members/migrations", "Back to Migration Records");
  const result = await getMemberMigrationHistory(memberId, page, sort);
  return <PageContainer className={embedded ? "space-y-3 sm:space-y-3" : undefined}>{!embedded && <PageHeader title="Member Migration History" backHref={navigation.backHref} backLabel={navigation.backLabel} description="Recorded movements involving your accessible branches. History stays with the event even when the member moves again. No earlier movements are inferred." />}
    {result.rows.length ? <MigrationHistoryTable rows={result.rows} sort={sort} /> : <EmptyState title="No migration records" description="No recorded movements are available within your branch access." />}
    <Pagination label="Migration history pagination" page={result.page} pageSize={10} total={result.total} noun="movements" hrefForPage={page=>{const url=new URL(navigation.pageHref(page),"https://upc.invalid");if(sort)url.searchParams.set("sort",sort);if(embedded)url.searchParams.set("tab","migrations");return url.pathname+url.search;}} />
  </PageContainer>;
}
