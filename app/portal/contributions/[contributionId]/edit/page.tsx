import Loading from "./loading";
import { Suspense } from "react";
import { notFound } from "next/navigation";


import { PageContainer } from "@/components/ui/page-container";
import { PageHeader } from "@/components/ui/page-header";

import { createAdminClient } from "@/lib/supabase/admin";
import { getHistoricalRecordBranches } from "@/lib/historical-records";

import { updateContribution } from "../../actions";
import { requireContributionsPermission } from "../../access";
import {
  loadContributionForEdit,
  loadContributionEditOptions,
} from "../../data";
import { ContributionForm } from "../../ContributionForm";

type EditContributionPageProps = {
  params: Promise<{
    contributionId: string;
  }>;
};

export default function EditContributionPage(
  props: EditContributionPageProps,
) {
  return (
    <Suspense fallback={<Loading />}>
      <EditContributionContent {...props} />
    </Suspense>
  );
}

async function EditContributionContent({
  params,
}: EditContributionPageProps) {
  const access = await requireContributionsPermission(
    "contributions.update",
  );

  const { contributionId } = await params;
  const admin = createAdminClient();
  const branches = await getHistoricalRecordBranches(access, admin);
  const contribution = await loadContributionForEdit(
    admin,
    branches,
    contributionId,
  );

  if (!contribution) {
    notFound();
  }
  const options = await loadContributionEditOptions(access, admin, contribution);

  const updateAction = updateContribution.bind(
    null,
    contribution.id,
  );

  return (
    <PageContainer className="max-w-3xl">
      <PageHeader
        backHref="/portal/contributions"
        backLabel="Back to Contributions"
        inTopBar
        title="Edit Contribution"
      />

      {!contribution.serviceId && contribution.deletedServiceName &&
        <p className="text-sm text-slate-600">The linked service “{contribution.deletedServiceName}” was deleted.</p>}
      <ContributionForm
        branches={branches.filter((branch) => branch.id === contribution.churchBranchId)}
        members={options.members}
        services={options.services}
        action={updateAction}
        submitLabel="Save Changes"
        values={{
          memberId: contribution.memberId,
          contributorType: contribution.contributorType,
          visitorName: contribution.visitorName,
          serviceId: contribution.serviceId,
          churchBranchId: contribution.churchBranchId,
          contributionType: contribution.contributionType,
          amount: String(contribution.amount),
          contributionDate: contribution.contributionDate,
          paymentMethod: contribution.paymentMethod,
          notes: contribution.notes,
        }}
      />
    </PageContainer>
  );
}
