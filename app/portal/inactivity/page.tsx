import { BranchCard } from "@/components/ui/branch-card";
import { selectPortalBranches } from "@/lib/portal-branch-server";
import { cacheLife, cacheTag } from "next/cache";
import { PageSkeleton } from "@/components/ui/page-skeleton";
import { Suspense } from "react";
import { Activity } from "lucide-react";
import { EmptyState } from "@/components/ui/empty-state";
import { PageContainer } from "@/components/ui/page-container";
import { getBranchMemberInactivity, getInactivityBranchOptions } from "@/lib/inactivity/server";

import InactivityMonitoring from "./InactivityMonitoring";
import ThresholdSettings from "./ThresholdSettings";

type PageProps = { searchParams: Promise<{ branch?: string | string[] }> };

export default function InactivityPage(props: PageProps) {
  return <Suspense fallback={<PageSkeleton showHeader={false} kind="table" fields={6} metrics={4} columns={5} label="inactivity" />}><InactivityContent {...props} /></Suspense>;
}

async function InactivityContent({ searchParams }: PageProps) {
  await searchParams;
  return CachedInactivityContent();
}

async function CachedInactivityContent() {
  "use cache: private";
  cacheLife({ stale: 30 });
  cacheTag("portal:inactivity");
  const { branches: availableBranches, canManageSettings, canCreateFollowUps, canViewFollowUps, canViewMemberStatus, canUpdateMemberStatus } = await getInactivityBranchOptions();
  const branches = await selectPortalBranches(availableBranches);
  const rows = (await Promise.all(branches.map(async branch => (await getBranchMemberInactivity(branch.id)).map(row => ({ ...row, branchName: branch.name }))))).flat();



  return (
    <PageContainer>


      {!branches.length ? (
        <EmptyState icon={<Activity className="h-5 w-5" />} title="No active branch access"
          description="There are no active church branches available to your account for inactivity monitoring." />
      ) : (
        <>
          <BranchCard branches={branches} />
          <InactivityMonitoring rows={rows} canCreateFollowUps={canCreateFollowUps} canViewFollowUps={canViewFollowUps} canViewMemberStatus={canViewMemberStatus} canUpdateMemberStatus={canUpdateMemberStatus} />
          {canManageSettings && <details className="rounded-2xl border border-slate-200 bg-white p-4">
            <summary className="cursor-pointer text-sm font-medium text-slate-600">Follow-up Threshold Settings</summary>
            <div className="mt-4 grid items-start gap-4 lg:grid-cols-2">{branches.map(branch => <ThresholdSettings key={branch.id} branch={branch} canManage={canManageSettings} />)}</div>
          </details>}

        </>
      )}
    </PageContainer>
  );
}
