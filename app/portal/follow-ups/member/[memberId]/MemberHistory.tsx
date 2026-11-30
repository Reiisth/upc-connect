import { MemberAvatar } from "@/components/ui/member-avatar";
import { cacheLife, cacheTag } from "next/cache";
import { MemberRecordsPanelSkeleton } from "@/app/portal/members/[memberId]/MemberRecordsSkeleton";
import { PageSkeleton } from "@/components/ui/page-skeleton";
import { memberHistoryNavigation } from "@/lib/member-history-navigation";
import Link from "@/components/ui/intent-link";
import { Suspense } from "react";
import { notFound } from "next/navigation";
import { CalendarDays, Handshake, MapPin, MessageSquare, MoreHorizontal, Pencil, Phone, Plus, UserRoundCog } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardTitle, standardCardPadding } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { PageContainer } from "@/components/ui/page-container";
import { PageHeader } from "@/components/ui/page-header";
import { StatusBadge } from "@/components/ui/status-badge";
import { TableActionButton } from "@/components/ui/table-action-button";
import { createAdminClient } from "@/lib/supabase/admin";
import { hasPermission } from "@/lib/permissions";
import { getBranchMemberInactivity } from "@/lib/inactivity/server";
import { formatAttendanceDate, getAttendanceFlag } from "@/lib/inactivity/presentation";
import { requireFollowUpsPermission } from "../../access";
import { loadFollowUpBranches, loadFollowUpMember, loadFollowUpRecords } from "../../data";
import { FollowUpOutcomeBadge } from "../../FollowUpOutcomeBadge";
import { isUuid, METHOD_LABELS } from "../../types";

type Props = { params: Promise<{ memberId: string }>; searchParams: Promise<{ saved?: string; returnTo?: string | string[] }> };
type HistoryProps = Props & { embedded?: boolean };
export default function MemberFollowUpPage(props: HistoryProps) {
  return <Suspense fallback={props.embedded ? <MemberRecordsPanelSkeleton tab="follow-ups" /> : <PageSkeleton kind="history" fields={6} metrics={4} columns={5} label="follow ups member" />}><MemberFollowUpContent {...props} /></Suspense>;
}
async function MemberFollowUpContent({ params, searchParams, embedded }: HistoryProps) {
  "use cache: private";
  cacheLife({ stale: 30 });
  cacheTag("portal:follow-ups");
  const access = await requireFollowUpsPermission("follow_ups.view");
  const { memberId } = await params;
  const navigationParams = await searchParams;
  const navigation = memberHistoryNavigation(memberId, navigationParams?.returnTo, "/portal/follow-ups", "Back to Follow-ups");
  if (!isUuid(memberId)) notFound();
  const admin = createAdminClient();
  const [branches, history] = await Promise.all([loadFollowUpBranches(access, admin), loadFollowUpRecords(access, admin, memberId)]);
  const member = await loadFollowUpMember(access, admin, memberId, history);
  if (!member) notFound();
  const currentBranch = branches.find((branch) => branch.id === member.branchId);
  const canCreate = hasPermission(access.permissions, "follow_ups.create") && Boolean(currentBranch?.isActive);
  const canReview = hasPermission(access.permissions, "members.update") && member.branchId && access.branchIds.includes(member.branchId);
  const summary = hasPermission(access.permissions, "inactivity.view") && currentBranch?.isActive && !member.isArchived
    ? (await getBranchMemberInactivity(currentBranch.id)).find((row) => row.memberId === member.id) : null;
  const status = summary ? getAttendanceFlag(summary) : null;
  const needsFollowUp = status === "needs_follow_up";
  const recordAction = canCreate && <Button asChild><Link preserveContext href={`/portal/follow-ups/new?memberId=${member.id}&branchId=${member.branchId}`}><Plus />Record Follow-up</Link></Button>;
  const reviewAction = canReview && <Button asChild variant="secondary"><Link preserveContext href={`/portal/members/${member.id}/edit`}><UserRoundCog />Review Member Status</Link></Button>;

  return <PageContainer className={embedded ? "space-y-3 sm:space-y-3" : undefined}>
    {!embedded && <PageHeader backHref={navigation.backHref} backLabel={navigation.backLabel} inTopBar title="Follow-up History"
      description="Recorded staff actions, newest first. History stays with its original branch after a member transfers."
      action={<>
        {hasPermission(access.permissions, "members.view") && member.branchId && access.branchIds.includes(member.branchId) && <Button asChild variant="outline"><Link preserveContext href={`/portal/members/${member.id}`}>Open Member</Link></Button>}
      </>} />}
    {navigationParams.saved === "1" && <p role="status" className="text-sm text-emerald-700">Follow-up saved successfully.</p>}
    <Card><CardContent className={`space-y-2.5 ${standardCardPadding}`}>
      {!embedded && <div>
        <div className="flex items-center gap-3">
          {hasPermission(access.permissions, "members.view") && member.branchId && access.branchIds.includes(member.branchId) &&
            <MemberAvatar name={member.name} status={member.memberStatus} />}
          <h2 className="font-radio-canada text-2xl font-semibold text-[#203264] sm:text-3xl">{member.name}</h2>
        </div>
        <p className="mt-2 text-sm text-slate-500">{currentBranch?.name ?? "Outside your branch access"}{member.isArchived ? " - Archived member" : ""}</p>
      </div>}
      <div className="flex items-start justify-between gap-2 sm:gap-4">
      {summary && (
        <div className="grid min-w-0 flex-1 grid-cols-2 gap-2 sm:gap-4">
          <div>
            <p className="text-xs font-medium uppercase tracking-wide text-slate-500">Consecutive absences</p>
            <p className="mt-2 text-2xl font-bold tabular-nums text-[#203264] sm:text-5xl">{summary.consecutiveAbsentWeeks ?? "--"}<span className="ml-2 text-sm font-medium text-slate-500 sm:text-lg">/ {summary.inactivityThresholdWeeks}</span></p>
          </div>
          <div>
            <p className="text-xs font-medium uppercase tracking-wide text-slate-500">Present rate</p>
            <p className="mt-2 text-2xl font-bold tabular-nums text-[#203264] sm:text-5xl">{summary.recentAttendanceRate === null ? "--" : `${new Intl.NumberFormat("en-PH", { maximumFractionDigits: 1 }).format(summary.recentAttendanceRate)}%`}</p>
          </div>
        </div>
      )}
        <StatusBadge className={summary ? "ml-auto max-w-[36%] shrink-0" : "ml-auto"} variant={needsFollowUp ? "warning" : status === "monitoring" ? "success" : "muted"}>{needsFollowUp ? "Needs Follow-up" : status === "monitoring" ? "Monitoring" : summary ? "Unknown" : "Attendance status unavailable"}</StatusBadge>
      </div>
      {(canCreate || canReview) && <div className="flex flex-wrap items-end justify-end gap-2">
        {needsFollowUp && canCreate ? <>{reviewAction}{recordAction}</> : <>
          {recordAction && <div className="mr-auto">{recordAction}</div>}
          {reviewAction}
        </>}
      </div>}
    </CardContent></Card>

    {!history.length ? <EmptyState title="No follow-ups recorded" description="No historical follow-up actions are visible for this member within your branch access." /> :
      <section aria-label="Chronological follow-up history" className="space-y-3">{history.map((row) => {
        const MethodIcon = { call: Phone, message: MessageSquare, visit: MapPin, in_person: Handshake, other: MoreHorizontal }[row.method];
        return <Card key={row.id}>
        <CardContent className={`space-y-2 text-sm text-slate-600 ${standardCardPadding}`}><div className="flex flex-wrap items-center justify-between gap-3">
          <CardTitle className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm"><span className="inline-flex items-center gap-1.5"><CalendarDays className="h-4 w-4 text-[#365FA6]" aria-hidden="true" />{formatAttendanceDate(row.followUpDate)}</span><span className="inline-flex items-center gap-1.5 font-medium"><MethodIcon className="h-4 w-4 text-slate-400" aria-hidden="true" />{METHOD_LABELS[row.method]}</span></CardTitle>
          <div className="flex items-center gap-3"><FollowUpOutcomeBadge outcome={row.outcome} />
            {hasPermission(access.permissions, "follow_ups.update") && row.branchIsActive && <TableActionButton preserveContext href={`/portal/follow-ups/${row.id}/edit`} icon={<Pencil />}>Edit</TableActionButton>}
          </div>
        </div>
          <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-slate-500"><p>Branch: {row.branchName}</p><p>Followed up by: {row.performerName || "Not specified / account removed"}</p><p>Next follow-up: {formatAttendanceDate(row.nextFollowUpDate)}</p></div>
          <p className="whitespace-pre-wrap break-words">{row.notes || "No notes recorded."}</p>
        </CardContent>
      </Card>; })}</section>}
  </PageContainer>;
}
