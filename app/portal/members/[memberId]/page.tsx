import { MemberAvatar } from "@/components/ui/member-avatar";
import { cacheLife, cacheTag } from "next/cache";
import { MemberRecordsTabs } from "./MemberRecordsTabs";
import { MemberRecordsPanelSkeleton } from "./MemberRecordsSkeleton";
import { MemberRecordsRouteSkeleton } from "./MemberRecordsRouteSkeleton";
import Link from "@/components/ui/intent-link";
import { memberRecordsHref, memberRecordsNavigation } from "@/lib/member-history-navigation";
import { getCurrentUserPermissions } from "@/lib/permissions-server";
import { Suspense } from "react";
import { MapPin, UserRound } from "lucide-react";
import { BranchCard } from "@/components/ui/branch-card";

import { Button } from "@/components/ui/button";
import { Card, CardContent, standardCardPadding } from "@/components/ui/card";
import { PageContainer } from "@/components/ui/page-container";
import { PageHeader } from "@/components/ui/page-header";
import { StatusBadge } from "@/components/ui/status-badge";
import { hasPermission } from "@/lib/permissions";
import { findStaffMember, requireStaffMember } from "../data";
import { MemberArchiveControl } from "../MemberArchiveControl";
import { getAccessibleActiveBranches } from "../../services/access";
import MemberChurchEditor from "../MemberChurchEditor";
import MemberAccountEditor from "../MemberAccountEditor";
import { getAccountTargetScopes } from "../../accounts/target-scope";
import MemberCardButton from "../MemberCardButton";
import { loadMemberAccountEmail } from "../account-email";
import { MemberDepartureControl } from "../MemberDepartureControl";

type Query = { returnTo?: string | string[]; tab?: string | string[]; page?: string; sort?: string; saved?: string };
type Props = { params: Promise<{ memberId: string }>; searchParams?: Promise<Query> };

const historyTabs = [
  { id: "baptisms", label: "Baptisms", permission: "baptisms.view", load: () => import("../../baptisms/member/[memberId]/MemberHistory") },
  { id: "contributions", label: "Contributions", permission: "contributions.view", load: () => import("../../contributions/member/[memberId]/MemberHistory") },
  { id: "attendance", label: "Attendance", permission: "attendance.view", load: () => import("../../attendance/member/[memberId]/MemberHistory") },
  { id: "follow-ups", label: "Follow ups", permission: "follow_ups.view", load: () => import("../../follow-ups/member/[memberId]/MemberHistory") },
  { id: "migrations", label: "Migration", permission: "members.view", load: () => import("./migrations/MemberHistory") },
] as const;

async function MemberHistoryPanel({ tab, memberId, query }: { tab: typeof historyTabs[number]; memberId: string; query: Query }) {
  const { default: History } = await tab.load();
  return <History embedded params={Promise.resolve({ memberId })} searchParams={Promise.resolve(query)} />;
}

export default function MemberPage(props: Props) {
  return <Suspense fallback={<MemberRecordsRouteSkeleton />}><Content {...props} /></Suspense>;
}

async function Content({ params, searchParams }: Props) {
  "use cache: private";
  cacheLife({ stale: 120 });
  cacheTag("portal:members");
  const { memberId } = await params;
  const query = (await searchParams) ?? {};
  const requestedTab = historyTabs.find(tab => tab.id === query.tab);
  const navigation = memberRecordsNavigation(memberId, requestedTab?.id, query.returnTo);
  let staffMember;
  if (requestedTab) {
    const permissions = await getCurrentUserPermissions();
    if (hasPermission(permissions, requestedTab.permission)) {
      staffMember = hasPermission(permissions, "members.view") ? await findStaffMember(memberId, "members.view") : null;
      if (!staffMember) {
        // Historical access is checked against the record's branch by its module.
        return <PageContainer className="max-w-5xl">
          <PageHeader inTopBar title="Member Records" backHref={navigation.backHref} backLabel={navigation.backLabel} />
          <MemberRecordsTabs activeTab={requestedTab.id} tabs={[{ id: requestedTab.id, label: requestedTab.label, href: memberRecordsHref(memberId, requestedTab.id, { returnTo: navigation.backHref }) }]}>
            <Suspense fallback={<MemberRecordsPanelSkeleton tab={requestedTab.id} />}>
              <MemberHistoryPanel tab={requestedTab} memberId={memberId} query={{ ...query, returnTo: navigation.backHref }} />
            </Suspense>
          </MemberRecordsTabs>
        </PageContainer>;
      }
    }
  }
  const { member, access, admin } = staffMember ?? await requireStaffMember(memberId, "members.view");
  const can = (permission: typeof access.permissions[number]) => hasPermission(access.permissions, permission);
  const visibleHistory = historyTabs.filter(tab => can(tab.permission));
  const historyTab = visibleHistory.find(tab => tab.id === query.tab);
  const activeTab = historyTab?.id ?? "profile";
  const tabs = [{ id: "profile", label: "Profile" } as const, ...visibleHistory].map(({ id, label }) => {
    const params = new URLSearchParams();
    if (id !== "profile") params.set("tab", id);
    params.set("returnTo", navigation.backHref);
    return { id, label, href: `/portal/members/${memberId}${params.size ? `?${params}` : ""}` };
  });
  const [{ data: branch }, { data: department }] = await Promise.all([
    member.church_branch_id ? admin.from("church_branches").select("name").eq("id", member.church_branch_id).maybeSingle() : Promise.resolve({ data: null }),
    member.department_id ? admin.from("departments").select("name").eq("id", member.department_id).maybeSingle() : Promise.resolve({ data: null }),
  ]);
  const account = activeTab === "profile" ? await loadMemberAccountEmail(admin, memberId) : null;

  const { data: linkedProfile } = account ? await admin.from("profiles").select("display_name,archived_at").eq("id", account.userId).maybeSingle() : { data: null };
  const target = account && can("accounts.update_display_name") ? (await getAccountTargetScopes(access, admin, account.userId)).get(account.userId) : null;
  const accountEditable = Boolean(account && linkedProfile && !linkedProfile.archived_at && target?.canChangeAccount);
  const fullName = [member.first_name, member.middle_name, member.last_name].filter(Boolean).join(" ");
  const accountStatus = member.account_status === "connected" ? "Connected" : member.account_status === "invited" ? "Invited" : "No Account";
  const profileStatus = member.profile_status === "completed" ? "Complete" : "Incomplete";
  const address = [member.street_address, member.barangay, member.city, member.province, member.country].filter(Boolean).join(", ");
  const canEditChurch = activeTab === "profile" && !member.is_archived && can("members.update");
  const branches = canEditChurch ? await getAccessibleActiveBranches(access, admin) : [];
  const { data: departments, error: departmentsError } = canEditChurch ? await admin.from("departments").select("id,name,is_active").order("name") : { data: [], error: null };
  if (departmentsError) throw new Error("Unable to load departments.");
  const departmentOptions = (departments ?? []).filter(row => row.is_active || row.id === member.department_id);

  const memberReturn = encodeURIComponent(`/portal/members/${memberId}`);
  const canConnectAccount = member.account_status === "no_account" &&
    !member.is_archived && can("members.link_account");

  return <PageContainer className="max-w-5xl">
    <PageHeader inTopBar title="Member Records" backHref={navigation.backHref} backLabel={navigation.backLabel} />

    <BranchCard context={
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex min-w-0 items-center gap-3 sm:gap-4">
          <MemberAvatar firstName={member.first_name} lastName={member.last_name} status={member.member_status} className="h-14 w-14 text-xl sm:h-16 sm:w-16 sm:text-2xl [&>span:last-child]:h-4 [&>span:last-child]:w-4" />
          <div className="min-w-0">
            <h2 className="min-w-0 break-words font-body text-2xl font-semibold leading-tight tracking-tight text-[#203264] sm:text-3xl lg:text-4xl">{fullName}</h2>
            <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1">
              <p className="flex min-w-0 items-start gap-1.5 text-sm leading-relaxed text-slate-600">
                <MapPin className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                <span className="min-w-0 break-words">{branch?.name ?? "Not assigned"}</span>
              </p>
              <span className="inline-flex border-l border-slate-300 pl-3">
                <MemberCardButton member={{ ...member, department, church_branch: branch }} />
              </span>
            </div>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {member.departed_at ? <StatusBadge variant="warning">Departed</StatusBadge> : member.is_archived && <StatusBadge variant="muted">Archived</StatusBadge>}
          {canConnectAccount && <Button asChild>
            <Link preserveContext href={`/portal/members/invite?memberId=${memberId}&returnTo=${memberReturn}`}>Connect Account</Link>
          </Button>}
        </div>
      </div>
    }>
      {can("members.archive") && <div role="group" aria-label="Member record actions"
        className="flex flex-wrap justify-end gap-2 border-t border-[#E5EEFC] pt-3">
        {!member.is_archived && <MemberDepartureControl memberId={memberId} />}
        <MemberArchiveControl memberId={memberId} memberName={fullName} archived={member.is_archived} departed={Boolean(member.departed_at)} />
      </div>}
    </BranchCard>

    <MemberRecordsTabs tabs={tabs} activeTab={activeTab}>
    {historyTab ? <Suspense key={historyTab.id} fallback={<MemberRecordsPanelSkeleton tab={historyTab.id} />}>
      <MemberHistoryPanel tab={historyTab} memberId={memberId} query={{ ...query, returnTo: navigation.backHref }} />
    </Suspense> : <>
      <MemberChurchEditor memberId={memberId} member={member} branches={branches} departments={departmentOptions} canEdit={canEditChurch}>
          <dl className="grid gap-x-8 gap-y-4 sm:grid-cols-2 lg:grid-cols-3">
            <Info label="Church Branch" value={branch?.name ?? "Not assigned"} />
            <Info label="First Attendance (Historical)" value={member.first_attendance_date ?? "Unknown"} />
            <Info label="Department" value={department?.name ?? "Not assigned"} />
            <Info label="Position" value={member.position ?? "Not provided"} />
            <Info label="Zone" value={member.zone == null ? "Not assigned" : String(member.zone)} />
          </dl>
      </MemberChurchEditor>

      <MemberAccountEditor memberId={memberId} displayName={linkedProfile?.display_name ?? ""}
        canEditName={accountEditable && can("accounts.update_display_name")}
        badge={<StatusBadge variant={member.account_status === "connected" ? "success" : member.account_status === "invited" ? "warning" : "muted"}>{accountStatus}</StatusBadge>}>
        <Info label="Account Email" value={account ? account.email ?? "No email available" : "No linked account"} />
      </MemberAccountEditor>

      <Card>
        <CardContent className={`space-y-2.5 ${standardCardPadding}`}>
          <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="flex items-center gap-2 font-semibold text-[#203264]"><UserRound className="h-4 w-4 text-[#365FA6]" aria-hidden="true" />Personal Information</h2>
            <StatusBadge variant={member.profile_status === "completed" ? "success" : "muted"}>{profileStatus}</StatusBadge>
          </div>
          <dl className="grid gap-x-8 gap-y-4 sm:grid-cols-2">
            <Info label="Phone" value={member.phone_number ?? "Not provided"} />
            <Info label="Birthday" value={member.birth_date ?? "Not provided"} />
            <Info label="Gender" value={member.gender ? member.gender.charAt(0).toUpperCase() + member.gender.slice(1) : "Not provided"} />
            <Info label="Address" value={address || "Not provided"} className="sm:col-span-2" />
          </dl>
        </CardContent>
      </Card>

    </>}
    </MemberRecordsTabs>
  </PageContainer>;
}

function Info({ label, value, className = "" }: { label: string; value: string; className?: string }) {
  return <div className={className}><dt className="text-xs font-medium uppercase tracking-wide text-slate-500">{label}</dt><dd className="mt-1 break-words text-sm font-medium text-slate-800">{value}</dd></div>;
}
