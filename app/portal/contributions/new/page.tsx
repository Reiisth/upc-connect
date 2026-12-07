import Loading from "./loading";
import { recordingColumns, recordingFormPane, recordingLayout } from "./layout-styles";
import { Suspense } from "react";
import { HandCoins } from "lucide-react";

import { BranchCard } from "@/components/ui/branch-card";
import { hasPermission } from "@/lib/permissions";
import { getPortalBranchId } from "@/lib/portal-branch-server";
import { EmptyState } from "@/components/ui/empty-state";
import { PageContainer } from "@/components/ui/page-container";
import { PageHeader } from "@/components/ui/page-header";

import { createAdminClient } from "@/lib/supabase/admin";

import { requireContributionsPermission } from "../access";
import { recordContribution } from "../actions";
import { loadContributionOptions } from "../data";
import { ContributionForm } from "../ContributionForm";
import { loadRecentContributions, RecentContributions } from "../RecentContributions";

export default function NewContributionPage() {
  return (
    <Suspense fallback={<Loading />}>
      <NewContributionContent />
    </Suspense>
  );
}

async function NewContributionContent() {
  const access = await requireContributionsPermission(
    "contributions.create",
  );

  const admin = createAdminClient();
  const [options, branchId] = await Promise.all([loadContributionOptions(access, admin), getPortalBranchId()]);
  const branches = branchId ? options.branches.filter(branch => branch.id === branchId) : options.branches;
  const recent = branches.length && hasPermission(access.permissions, "contributions.view")
    ? await loadRecentContributions(admin, branches.map(branch => branch.id)) : null;

  return (
    <PageContainer>
      <PageHeader
        backHref="/portal/contributions"
        backLabel="Back to Contributions"
        inTopBar
        title="New Contribution"
      />

      <div className={recordingLayout}>
        <BranchCard />
        {branches.length === 0 ? (
          <EmptyState
            icon={<HandCoins className="h-5 w-5" />}
            title="No active branches available"
            description="You need access to an active church branch before recording a contribution."
          />
        ) : (
          <div className={recent ? recordingColumns : "min-h-0"}>
            <div className={recordingFormPane}>
              <ContributionForm
                {...options}
                branches={branches}
                recordingContext={{ branchId }}
                action={recordContribution.bind(null, branchId)}
                submitLabel="Save Contribution"
              />
            </div>
            {recent && (
              <RecentContributions recent={recent} emptyMessage="No contributions recorded for this branch selection yet." naturalHeight />
            )}
          </div>
        )}
      </div>
    </PageContainer>
  );
}
