import { BranchCard } from "@/components/ui/branch-card";
import { getPortalBranchId } from "@/lib/portal-branch-server";
import { cacheLife, cacheTag } from "next/cache";
import { PageSkeleton } from "@/components/ui/page-skeleton";
import { Suspense } from "react";
import Link from "next/link";
import { Plus } from "lucide-react";

import MembersTable from "./MembersTable";
import { requireMembersPermission } from "./access";

import { readAllPages } from "@/lib/supabase/read-all-pages";
import { createAdminClient } from "@/lib/supabase/admin";
import { parseMemberListFilters, type MemberListSearch } from "./list-filters";
import { redirect } from "next/navigation";
import { hasPermission } from "@/lib/permissions";

import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { PageContainer } from "@/components/ui/page-container";
import { PageHeader } from "@/components/ui/page-header";

export default function PortalMembersPage(props: {searchParams?: Promise<MemberListSearch>}) {
  return (
    <Suspense fallback={<PageSkeleton showHeader={false} kind="table" fields={6} metrics={0} columns={5} label="members" />}>
      <MembersPageContent {...props} />
    </Suspense>
  );
}

async function MembersPageContent({searchParams}: {searchParams?: Promise<MemberListSearch>}) {
  // Resolve Next's live URL promise before serializing private-cache arguments.
  return CachedMembersPageContent({ searchParams: await searchParams });
}

async function CachedMembersPageContent({searchParams}: {searchParams?: MemberListSearch}) {
  "use cache: private";
  cacheLife({ stale: 120 });
  cacheTag("portal:members");
  const access = await requireMembersPermission("members.view");
  const { branchIds, isSystemAdmin } = access;
  const canCreate = hasPermission(
    access.permissions,
    "members.create",
  );
  const canArchive = hasPermission(
    access.permissions,
    "members.archive",
  );
  const canLinkAccount = hasPermission(
    access.permissions,
    "members.link_account",
  );

  const admin = createAdminClient();

  if (!isSystemAdmin && !branchIds.length) return <PageContainer><PageHeader variant="overview" title="Members" /><EmptyState title="No branch assigned" description="Your account is not currently assigned to a church branch." /></PageContainer>;
  const filters = parseMemberListFilters({...searchParams,branch: (await getPortalBranchId()) ?? "all"});
  function scopedQuery() {
    const query = admin.from("members");
    return query;
  }
  const branchQuery = admin.from("church_branches").select("id,name").order("name");
  const branchResult = await (isSystemAdmin ? branchQuery : branchQuery.in("id", branchIds));
  if (branchResult.error) throw new Error("Unable to load member branches.");
  const branches = branchResult.data ?? [];
  if (filters.branch !== "all" && !branches.some(branch => branch.id === filters.branch)) redirect("/access-denied");
  const rows = await readAllPages((from, to) => {
    let query = scopedQuery().select("id,first_name,middle_name,last_name,member_status,account_status,profile_status,is_archived,departed_at,created_at,church_branch:church_branches(id,name)");
    if (!isSystemAdmin) query = query.in("church_branch_id",branchIds);
    if (filters.branch !== "all") query = query.eq("church_branch_id",filters.branch);
    return query.order("created_at", { ascending: false }).order("id").range(from, to);
  });
  const normalizedMembers = rows.map(member => ({...member, church_branch: Array.isArray(member.church_branch) ? member.church_branch[0] ?? null : member.church_branch ?? null}));
  return (
    <PageContainer>
      <PageHeader variant="overview"
        title="Members"

      />

      <BranchCard branches={branches} />

      <MembersTable showMetrics actions={canCreate ? (
            <Button asChild><Link href="/portal/members/new"><Plus />Create Member</Link></Button>
          ) : undefined}
        members={normalizedMembers}
        paging={{clientPagination: true, clientFiltering: true, total: rows.length, sourceCount: rows.length, filters, branches}}
        canArchive={canArchive}
        canLinkAccount={canLinkAccount}
      />
    </PageContainer>
  );
}
