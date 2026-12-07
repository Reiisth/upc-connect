import { Suspense } from "react";
import { notFound, redirect } from "next/navigation";
import { HandCoins, MapPin } from "lucide-react";
import { BranchCard } from "@/components/ui/branch-card";
import { PageContainer } from "@/components/ui/page-container";
import { PageHeader } from "@/components/ui/page-header";
import Loading from "./loading";
import { hasPermission } from "@/lib/permissions";
import { formatServiceDate } from "@/lib/service-formatting";
import { createAdminClient } from "@/lib/supabase/admin";
import { loadAccessibleService } from "../../../attendance/data";
import { requireContributionsPermission } from "../../../contributions/access";
import { createServiceContribution } from "../../../contributions/actions";
import { ContributionForm } from "../../../contributions/ContributionForm";
import { loadContributionOptions } from "../../../contributions/data";
import { loadRecentContributions, RecentContributions } from "../../../contributions/RecentContributions";

type Props = { params: Promise<{ serviceId: string }> };

export default function RecordServiceContributionsPage({ params }: Props) {
  return <Suspense fallback={<Loading />}>
    <RecordContributionContent params={params} />
  </Suspense>;
}

async function RecordContributionContent({ params }: Props) {
  const [{ serviceId }, access] = await Promise.all([params, requireContributionsPermission("contributions.create")]);
  if (!hasPermission(access.permissions, "services.view")) redirect("/access-denied");
  if (!/^[0-9a-f-]{36}$/i.test(serviceId)) notFound();

  const admin = createAdminClient();
  const service = await loadAccessibleService(access, admin, serviceId);
  if (!service) notFound();

  const backHref = `/portal/services/${service.id}?tab=contributions`;
  if (service.status === "cancelled") redirect(backHref);
  const canView = hasPermission(access.permissions, "contributions.view");
  const [options, recent] = await Promise.all([
    loadContributionOptions(access, admin, false),
    canView ? loadRecentContributions(admin, [service.churchBranchId], service.id) : null,
  ]);

  return <PageContainer>
    <PageHeader inTopBar title="Record Contributions" backHref={backHref} backLabel="Back to Service Details" />
    <div className="grid gap-4 lg:h-[calc(100dvh-64px-var(--portal-page-inset,1.25rem)-var(--portal-page-inset,1.25rem))] lg:grid-rows-[auto_minmax(0,1fr)]">
    <BranchCard context={<div className="flex min-w-0 items-center gap-3 sm:gap-4">
      <HandCoins className="size-7 shrink-0 text-[#365FA6] sm:size-8 lg:size-9" aria-hidden="true" />
      <div className="min-w-0">
        <h2 className="break-words font-body text-2xl font-semibold leading-tight tracking-tight text-[#203264] sm:text-3xl lg:text-4xl">{service.name}</h2>
        <p className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-slate-600">
          <span className="flex items-center gap-1.5"><MapPin className="size-4 shrink-0" aria-hidden="true" />{service.branch?.name ?? "Unknown branch"}</span>
          <time dateTime={service.serviceDate}>{formatServiceDate(service.serviceDate)}</time>
        </p>
      </div>
    </div>} />
    <div className={canView ? "grid min-h-0 gap-4 lg:grid-cols-2 lg:grid-rows-[minmax(0,1fr)]" : "min-h-0"}>
      <div className="min-w-0 lg:min-h-0 lg:max-h-full lg:overflow-y-auto lg:overscroll-contain lg:[scrollbar-width:thin]">
      <ContributionForm {...options} action={createServiceContribution.bind(null, service.id)}
        serviceContext={{ branchId: service.churchBranchId, returnHref: backHref }}
        submitLabel="Save Contribution" />
      </div>
      {recent && <RecentContributions recent={recent} emptyMessage="No contributions recorded for this service yet." />}
    </div>
    </div>
  </PageContainer>;
}
