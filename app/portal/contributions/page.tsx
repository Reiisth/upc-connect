import { getPortalBranchId, selectPortalBranches } from "@/lib/portal-branch-server";
import Loading from "./loading";
import Link from "@/components/ui/intent-link";
import { Suspense } from "react";
import { HandCoins, Plus } from "lucide-react";

import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { PageContainer } from "@/components/ui/page-container";
import { PageHeader } from "@/components/ui/page-header";

import { createAdminClient } from "@/lib/supabase/admin";
import { getHistoricalRecordBranches } from "@/lib/historical-records";

import {
  requireContributionsPermission,
} from "./access";
import { hasPermission } from "@/lib/permissions";
import { loadContributionListPage, loadContributionWorkingSet } from "./list-data";
import { defaultContributionListQuery } from "./list-query";
import ContributionsTable from "./ContributionsTable";

export default function ContributionsPage() {
  return (
    <Suspense fallback={<Loading />}>
      <ContributionsContent />
    </Suspense>
  );
}

async function ContributionsContent() {
  const access = await requireContributionsPermission(
    "contributions.view",
  );
  const admin = createAdminClient();
  const branches = await selectPortalBranches(await getHistoricalRecordBranches(access, admin));
  const initialPage = branches.length ? await loadContributionListPage(admin, access, branches,
    defaultContributionListQuery(), (await getPortalBranchId()) ?? "all") : null;
  const canCreate = hasPermission(
    access.permissions,
    "contributions.create",
  );
  const canUpdate = hasPermission(
    access.permissions,
    "contributions.update",
  );

  return (
    <PageContainer>
      <PageHeader variant="overview"
        title="Contributions"

      />

      {!initialPage ? (
        <EmptyState
          icon={<HandCoins className="h-5 w-5" />}
          title="No branch access"
          description="There are no church branches available for your account, so contributions cannot be displayed."
        />
      ) : (
        <ContributionsTable actions={canCreate ? (
            <Button asChild>
              <Link preserveContext href="/portal/contributions/new">
                <Plus />
                New Contribution
              </Link>
            </Button>
          ) : undefined}
          initialPage={initialPage}
          workingSet={loadContributionWorkingSet(admin, branches, initialPage)}
          branches={branches}
          canUpdate={canUpdate}
        />
      )}
    </PageContainer>
  );
}
