import { Suspense } from "react";
import { notFound, redirect } from "next/navigation";
import { HandCoins, MapPin } from "lucide-react";
import { BranchCard } from "@/components/ui/branch-card";
import { PageContainer } from "@/components/ui/page-container";
import { PageHeader } from "@/components/ui/page-header";
import { PageSkeleton } from "@/components/ui/page-skeleton";
import { FadingScrollArea } from "@/components/ui/fading-scroll-area";
import { hasPermission } from "@/lib/permissions";
import { formatServiceDate } from "@/lib/service-formatting";
import { createAdminClient } from "@/lib/supabase/admin";
import { loadAccessibleService } from "../../../attendance/data";
import { requireContributionsPermission } from "../../../contributions/access";
import { createServiceContribution } from "../../../contributions/actions";
import { ContributionForm } from "../../../contributions/ContributionForm";
import { loadContributionOptions } from "../../../contributions/data";
import { Card, CardContent, CardTitle, standardCardPadding } from "@/components/ui/card";
import { contributorName, formatContributionAmount, formatContributionType, formatMemberName, type ContributorType } from "../../../contributions/types";

type RecentContribution = {
  id: string;
  amount: string | number;
  contribution_type: string;
  contributor_type: ContributorType;
  visitor_name: string | null;
  member: Parameters<typeof formatMemberName>[0] | null;
};

type Props = { params: Promise<{ serviceId: string }> };

export default function RecordServiceContributionsPage({ params }: Props) {
  return <Suspense fallback={<PageSkeleton kind="form" fields={6} label="contribution recording" />}>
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
    canView ? admin.from("financial_contributions")
      .select("id,amount,contribution_type,contributor_type,visitor_name,member:members(first_name,middle_name,last_name)")
      .eq("service_id", service.id).eq("church_branch_id", service.churchBranchId)
      .order("created_at", { ascending: false }).order("id", { ascending: false }).limit(50)
      .overrideTypes<RecentContribution[], { merge: false }>() : null,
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
      {recent && <Card className="lg:min-h-0"><CardContent className={`flex min-h-0 flex-col lg:h-full lg:overflow-hidden ${standardCardPadding}`}>
        <CardTitle className="flex shrink-0 items-center gap-2 border-b border-slate-200 pb-2">
          <HandCoins className="size-4 text-[#365FA6]" aria-hidden="true" /><h2>Recent Contributions</h2>
        </CardTitle>
        {recent.error ? <p role="status" className="pt-3 text-sm text-slate-600">Unable to load recent contributions.</p>
          : recent.data?.length ? <FadingScrollArea label="Recent contributions for this service"><ul className="divide-y divide-slate-100 px-4 sm:px-5">
              {recent.data.map(record => <li key={record.id} className="flex items-start justify-between gap-3 py-3">
                <div className="min-w-0">
                  <p className="break-words text-sm font-medium text-[#203264]">{contributorName({
                    contributorType: record.contributor_type, visitorName: record.visitor_name,
                    memberName: record.member ? formatMemberName(record.member) : null,
                  })}</p>
                  <p className="text-xs text-slate-600">{formatContributionType(record.contribution_type)}</p>
                </div>
                <p className="shrink-0 text-right font-semibold tabular-nums text-[#203264]">{formatContributionAmount(record.amount)}</p>
              </li>)}
            </ul></FadingScrollArea> : <p className="pt-3 text-sm text-slate-600">No contributions recorded for this service yet.</p>}
      </CardContent></Card>}
    </div>
    </div>
  </PageContainer>;
}
