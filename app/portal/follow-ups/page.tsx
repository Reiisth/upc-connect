import { cacheLife, cacheTag } from "next/cache";
import Link from "@/components/ui/intent-link";
import { Suspense } from "react";
import { Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { PageContainer } from "@/components/ui/page-container";
import { PageHeader } from "@/components/ui/page-header";
import { MemberCareTabs } from "../MemberCareTabs";
import { hasPermission } from "@/lib/permissions";
import { createAdminClient } from "@/lib/supabase/admin";
import { manilaDate } from "@/lib/inactivity/calculate";
import { requireFollowUpsPermission } from "./access";
import { loadFollowUpBranches, loadFollowUpQueue } from "./data";
import FollowUpsTable from "./FollowUpsTable";
import Loading from "./loading";

export default function FollowUpsPage({ searchParams }: { searchParams?: Promise<{ case?: string | string[] }> } = {}) {
  return <Suspense fallback={<Loading />}><FollowUpsRoute searchParams={searchParams} /></Suspense>;
}
async function FollowUpsRoute({ searchParams }: { searchParams?: Promise<{ case?: string | string[] }> }) {
  const params = await searchParams;
  return FollowUpsContent(typeof params?.case === "string" ? params.case : undefined);
}
async function FollowUpsContent(caseId?: string) {
  "use cache: private";
  cacheLife({ stale: 30 });
  cacheTag("portal:follow-ups");
  const access = await requireFollowUpsPermission("follow_ups.view");
  const admin = createAdminClient();
  const branches = await loadFollowUpBranches(access, admin);
  const rows = await loadFollowUpQueue(access, admin, branches);
  const tabs = <MemberCareTabs active="follow-ups" canViewOther={hasPermission(access.permissions, "inactivity.view")} />;
  return <PageContainer>
    <PageHeader title="Member Care" inTopBar />

    {!branches.length ? <>{tabs}<EmptyState title="No branch access" description="Your account has no accessible branches for follow-up history." /></> :
      <FollowUpsTable key={caseId ?? "queue"} caseId={caseId} workspaceTabs={tabs} actions={hasPermission(access.permissions, "follow_ups.create") && branches.some((b) => b.isActive) ? <Button asChild><Link preserveContext href="/portal/follow-ups/new"><Plus />Record Follow-up</Link></Button> : undefined}
        rows={rows} branches={branches} today={manilaDate(new Date())} canUpdate={hasPermission(access.permissions, "follow_ups.update")}
        canCreate={hasPermission(access.permissions, "follow_ups.create")} />}
  </PageContainer>;
}
