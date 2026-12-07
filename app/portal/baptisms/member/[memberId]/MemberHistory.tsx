import { selectPortalBranches } from "@/lib/portal-branch-server";
import { MemberAvatar } from "@/components/ui/member-avatar";
import { cacheLife, cacheTag } from "next/cache";
import { MemberRecordsPanelSkeleton } from "@/app/portal/members/[memberId]/MemberRecordsSkeleton";
import { PageSkeleton } from "@/components/ui/page-skeleton";
import { memberHistoryNavigation } from "@/lib/member-history-navigation";
import { Suspense } from "react";
import { notFound } from "next/navigation";
import { Droplets, Flame, Pencil } from "lucide-react";
import { PageContainer } from "@/components/ui/page-container";
import { PageHeader } from "@/components/ui/page-header";
import { Card, CardContent, standardCardPadding } from "@/components/ui/card";
import { StatusBadge } from "@/components/ui/status-badge";
import { TableActionButton } from "@/components/ui/table-action-button";
import { hasPermission } from "@/lib/permissions";
import { createAdminClient } from "@/lib/supabase/admin";
import { getAccessibleActiveBranches } from "../../../services/access";
import { requireBaptismPermission } from "../../access";
import { getBaptismViewTypes } from "@/lib/baptism-view-scope";
import { formatBaptismType } from "../../types";
import { getBaptismUpdatePermission } from "../../access";

type Props = { params: Promise<{ memberId: string }>; searchParams: Promise<{ returnTo?: string | string[] }> };
type HistoryProps = Props & { embedded?: boolean };
export default function MemberBaptismRecordsPage(props: HistoryProps) {
  return <Suspense fallback={props.embedded ? <MemberRecordsPanelSkeleton tab="baptisms" /> : <PageSkeleton kind="history" fields={6} metrics={4} columns={5} label="baptisms member" />}><Content {...props} /></Suspense>;
}
async function Content({ params, searchParams, embedded }: HistoryProps) {
  "use cache: private";
  cacheLife({ stale: 60 });
  cacheTag("portal:baptisms");
  const access = await requireBaptismPermission("baptisms.view");
  const allowedTypes = getBaptismViewTypes(access.permissions);
  const { memberId } = await params;
  const navigationParams = await searchParams;
  const navigation = memberHistoryNavigation(memberId, navigationParams?.returnTo, "/portal/baptisms", "Back to Baptisms");
  if (!/^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(memberId)) notFound();
  const admin = createAdminClient();
  const branches = await getAccessibleActiveBranches(access, admin);
  if (!branches.length) notFound();
  const ids = (await selectPortalBranches(branches)).map(branch => branch.id);
  const { data: member, error: memberError } = await admin.from("members")
    .select("id,first_name,middle_name,last_name,church_branch_id,member_status,is_archived").eq("id", memberId).maybeSingle();
  if (memberError) throw new Error("Unable to load member baptism records.");
  if (!member) notFound();
  const { data: records, error } = await admin.from("baptism_records")
    .select("id,baptism_type,baptism_date,church_branch_id,officiated_by,location,notes")
    .eq("member_id", memberId).in("church_branch_id", ids).in("baptism_type", allowedTypes).order("baptism_type");
  if (error) throw new Error("Unable to load member baptism records.");
  const history = records ?? [];
  const currentBranch = branches.find(branch => branch.id === member.church_branch_id);
  if (!currentBranch && !history.length) notFound();
  const showStatus = Boolean(currentBranch) && hasPermission(access.permissions, "members.view");
  const name = [member.first_name, member.middle_name, member.last_name].filter(Boolean).join(" ");
  return <PageContainer className={embedded ? "py-0 sm:py-0" : undefined}>
    {!embedded && <PageHeader inTopBar title="Member Baptism Records" backHref={navigation.backHref} backLabel={navigation.backLabel} />}
    <Card>
      <CardContent className={`space-y-2.5 ${standardCardPadding}`}>
        {!embedded && <div>
          <div className="flex items-center gap-3">
            {showStatus && <MemberAvatar firstName={member.first_name} lastName={member.last_name} status={member.member_status} />}
            <h2 className="font-radio-canada text-2xl font-semibold text-[#203264] sm:text-3xl">{name}</h2>
          </div>
          <p className="mt-2 text-sm text-slate-500">{currentBranch?.name ?? "Outside your branch access"}{showStatus && member.is_archived ? " - Archived member" : ""}</p>
        </div>}
        <div className="grid gap-4 sm:grid-cols-2">
          {allowedTypes.map(type => {
            const record = history.find(row => row.baptism_type === type);
            const Icon = type === "water" ? Droplets : Flame;
            const label = `${formatBaptismType(type)} Baptism`;
            const updatePermission = getBaptismUpdatePermission(type);
            const recordedBranch = record && branches.find(branch => branch.id === record.church_branch_id)?.name;
            return <section key={type} aria-label={label} className="min-w-0 space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="flex items-center gap-2 font-semibold text-[#203264]">
                  <Icon className={`h-4 w-4 shrink-0 ${type === "water" ? "text-sky-600" : "text-amber-600"}`} aria-hidden="true" />
                  {label}
                </h2>
                {record && updatePermission && hasPermission(access.permissions, updatePermission) &&
                  <TableActionButton href={`/portal/baptisms/${record.id}/edit`} icon={<Pencil />} aria-label={`Edit ${label}`}>Edit</TableActionButton>}
              </div>
              {record ? <>
                <dl className="grid gap-2 text-sm sm:grid-cols-2">
                  <div><dt className="text-xs text-slate-500">Date</dt><dd className="font-medium text-[#203264]">{record.baptism_date ? new Date(`${record.baptism_date}T00:00:00+08:00`).toLocaleDateString("en-PH", { timeZone: "Asia/Manila", dateStyle: "medium" }) : "Date not recorded"}</dd></div>
                  <div><dt className="text-xs text-slate-500">Branch</dt><dd className="break-words">{recordedBranch}</dd></div>
                  <div><dt className="text-xs text-slate-500">Officiated by</dt><dd className="break-words">{record.officiated_by || "Not recorded"}</dd></div>
                  {record.location && <div><dt className="text-xs text-slate-500">Location</dt><dd className="break-words">{record.location}</dd></div>}
                </dl>
                {record.notes && <p className="whitespace-pre-wrap break-words text-sm text-slate-600">{record.notes}</p>}
              </> : <StatusBadge variant="muted">No accessible record</StatusBadge>}
            </section>;
          })}
        </div>
      </CardContent>
    </Card>
  </PageContainer>;
}
