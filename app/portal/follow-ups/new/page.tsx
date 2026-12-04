import { memberHistoryNavigation } from "@/lib/member-history-navigation";
import { Suspense } from "react";
import { ClipboardPen } from "lucide-react";

import { notFound } from "next/navigation";
import { EmptyState } from "@/components/ui/empty-state";
import { PageContainer } from "@/components/ui/page-container";
import { PageHeader } from "@/components/ui/page-header";
import { createAdminClient } from "@/lib/supabase/admin";
import { hasPermission } from "@/lib/permissions";
import { manilaDate } from "@/lib/inactivity/calculate";
import { requireFollowUpsPermission } from "../access";
import { createFollowUp } from "../actions";
import { loadFollowUpFormOptions } from "../data";
import FollowUpForm from "../FollowUpForm";
import Loading from "./loading";

type Props = { searchParams: Promise<{ memberId?: string | string[]; branchId?: string | string[]; caseId?: string | string[]; saved?: string; returnTo?: string | string[] }> };
export default function NewFollowUpPage(props: Props) {
  return <Suspense fallback={<Loading />}><NewFollowUpContent {...props} /></Suspense>;
}
async function NewFollowUpContent({ searchParams }: Props) {
  const access = await requireFollowUpsPermission("follow_ups.create");
  const options = await loadFollowUpFormOptions(access, createAdminClient());
  const params = await searchParams;
  const one = (value: string | string[] | undefined) => Array.isArray(value) ? value[0] : value;
  const requestedMember = one(params.memberId), requestedBranch = one(params.branchId), caseId = one(params.caseId);
  const member = requestedMember ? options.members.find((item) => item.id === requestedMember) : null;
  const branchId = requestedBranch || member?.branchId || options.branches[0]?.id || "";
  if ((requestedMember && !member) || (requestedBranch && !options.branches.some((b) => b.id === branchId)) || (member && member.branchId !== branchId)) notFound();
  const canView = hasPermission(access.permissions, "follow_ups.view");
  const navigation = memberHistoryNavigation(member?.id ?? "", params.returnTo, canView ? "/portal/follow-ups" : "/portal", canView ? "Back to Follow-ups" : "Back to Portal");
  return <PageContainer className="max-w-3xl">
    <PageHeader backHref={navigation.backHref} backLabel={navigation.backLabel}
      inTopBar
      title="Record Follow-up" />
    {params.saved === "1" && <p role="status" className="text-sm text-emerald-700">Follow-up recorded successfully.</p>}
    {!options.branches.length ? <EmptyState icon={<ClipboardPen className="size-5" />} title="No active branch access" /> :
      <FollowUpForm key={JSON.stringify([member?.id, branchId, caseId, params.saved])} {...options} action={createFollowUp} cancelHref={navigation.backHref} caseId={caseId}
        initialValues={{ branchId, memberId: member?.id ?? "", followUpDate: manilaDate(new Date()), method: "call", outcome: "contacted",
          followedUpBy: "", notes: "", nextFollowUpDate: "" }} />}
  </PageContainer>;
}
