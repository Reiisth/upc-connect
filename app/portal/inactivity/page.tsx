import { BranchCard } from "@/components/ui/branch-card";
import { selectPortalBranches } from "@/lib/portal-branch-server";
import { unstable_rethrow } from "next/navigation";
import { FeedbackMessage } from "@/components/ui/feedback-message";
import InactivitySkeleton from "./InactivitySkeleton";
import { Suspense } from "react";
import { Activity } from "lucide-react";
import { EmptyState } from "@/components/ui/empty-state";
import { PageContainer } from "@/components/ui/page-container";
import { PageHeader } from "@/components/ui/page-header";
import { MemberCareTabs } from "../MemberCareTabs";
import { getBranchMemberInactivity, getInactivityBranchOptions } from "@/lib/inactivity/server";

import InactivityMonitoring from "./InactivityMonitoring";
import ThresholdSettings from "./ThresholdSettings";

type PageProps = { searchParams: Promise<{ branch?: string | string[] }> };

export default function InactivityPage(props: PageProps) {
  return <Suspense fallback={<InactivitySkeleton />}><InactivityContent {...props} /></Suspense>;
}

async function InactivityContent({ searchParams }: PageProps) {
  await searchParams;
  const { branches: availableBranches, canManageSettings, canCreateFollowUps, canViewFollowUps, canViewAttendance, canViewMemberStatus, canUpdateMemberStatus } = await getInactivityBranchOptions();
  const branches = await selectPortalBranches(availableBranches);
  const rows = [];
  let monitoringUnavailable = false;
  try {
    // A summary scans attendance history. Avoid competing branch scans on
    // the same page request, especially on the hosted database.
    for (const branch of branches) {
      const summaries = await getBranchMemberInactivity(branch.id);
      rows.push(...summaries.map(row => ({ ...row, branchName: branch.name })));
    }
  } catch (error) {
    unstable_rethrow(error);
    monitoringUnavailable = true;
  }

  return (
    <PageContainer>
      <PageHeader title="Member Care" inTopBar />

      {!branches.length ? (
        <>
          <MemberCareTabs active="inactivity" canViewOther={canViewFollowUps} />
          <EmptyState icon={<Activity className="h-5 w-5" />} title="No active branch access"
            description="There are no active church branches available to your account for inactivity monitoring." />
        </>
      ) : (
        <>
          <BranchCard branches={branches} />
          <MemberCareTabs active="inactivity" canViewOther={canViewFollowUps} />
          {monitoringUnavailable ? <FeedbackMessage>
            Inactivity summaries could not be loaded. Try a single branch or refresh the page.
          </FeedbackMessage> : <InactivityMonitoring rows={rows} canCreateFollowUps={canCreateFollowUps} canViewFollowUps={canViewFollowUps} canViewAttendance={canViewAttendance} canViewMemberStatus={canViewMemberStatus} canUpdateMemberStatus={canUpdateMemberStatus} />}
          {canManageSettings && <details className="rounded-xl border border-slate-200 bg-white p-4">
            <summary className="cursor-pointer text-sm font-medium text-slate-600">Follow-up Threshold Settings</summary>
            <div className="mt-4 grid items-start gap-4 lg:grid-cols-2">{branches.map(branch => <ThresholdSettings key={branch.id} branch={branch} canManage={canManageSettings} />)}</div>
          </details>}

        </>
      )}
    </PageContainer>
  );
}
