"use client";

import { BadgeCheck, CircleAlert, ChevronDown, MailPlus, ExternalLink } from "lucide-react";
import Link from "@/components/ui/intent-link";
import { Button } from "@/components/ui/button";
import { MemberAvatar } from "@/components/ui/member-avatar";
import { StatusBadge } from "@/components/ui/status-badge";
import { MemberArchiveControl } from "./MemberArchiveControl";
import { DisconnectMemberButton } from "./DisconnectMemberButton";
import { usePortalBranch } from "@/components/portal-branch-context";
import type { Member } from "./MembersTable";

export function MemberMobileCard({ member, returnTo, canArchive, canLinkAccount }: { member: Member; returnTo: string; canArchive: boolean; canLinkAccount: boolean }) {
  const showBranch = (usePortalBranch().branchId ?? "all") === "all";
  const name = [member.first_name, member.middle_name, member.last_name].filter(Boolean).join(" ");
  const complete = member.profile_status === "completed";
  const ProfileIcon = complete ? BadgeCheck : CircleAlert;
  const account = member.account_status === "connected" ? "Connected" : member.account_status === "invited" ? "Invited" : "No Account";
  return <details className="group/member rounded-2xl border border-slate-200 bg-white shadow-sm">
    <summary className="flex min-h-20 cursor-pointer list-none items-center gap-3 rounded-2xl p-3 focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#5D94E8] [&::-webkit-details-marker]:hidden">
      <MemberAvatar firstName={member.first_name} lastName={member.last_name} status={member.member_status} />
      <div className="min-w-0 flex-1">
        <p title={name} className="line-clamp-2 break-words text-sm font-semibold leading-snug text-[#203264]">{name}</p>
        <div className="mt-1 flex min-w-0 items-center gap-2">
          {showBranch && <span title={member.church_branch?.name ?? "Not assigned"} className="min-w-0 truncate text-xs text-slate-500">{member.church_branch?.name ?? "Not assigned"}</span>}
          <StatusBadge variant={member.account_status === "connected" ? "success" : member.account_status === "invited" ? "warning" : "muted"} className="shrink-0 px-1.5 py-0.5 text-[10px]">{account}</StatusBadge>
        </div>
        {(member.departed_at || member.is_archived) && <p className="mt-1 text-[10px] font-medium text-slate-500">{member.departed_at ? "Departed" : "Archived"}</p>}
      </div>
      <div className="flex shrink-0 flex-col items-center gap-2">
        <span role="img" aria-label={`Profile ${complete ? "completed" : "incomplete"}`} title={`Profile ${complete ? "completed" : "incomplete"}`}><ProfileIcon aria-hidden="true" className={`h-4 w-4 ${complete ? "text-[#365FA6]" : "text-slate-400"}`} /></span>
        <ChevronDown aria-hidden="true" className="h-3 w-3 text-slate-400 transition-transform group-open/member:rotate-180" />
      </div>
    </summary>
    <div className="border-t border-slate-100 p-3">
      <div className="mb-2 flex justify-end">
        <Link preserveContext href={`/portal/members/${member.id}?returnTo=${encodeURIComponent(returnTo)}`} className="inline-flex min-h-6 items-center gap-1 rounded text-xs font-medium text-[#365FA6] hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#5D94E8]">View Profile<ExternalLink aria-hidden="true" className="h-3 w-3" /></Link>
      </div>
      <div className="flex flex-wrap gap-2 [&>*]:min-w-0 [&>*]:flex-[1_1_8rem] [&_button]:h-9 [&_button]:min-h-9 [&_button]:w-full [&_button]:px-3 [&_button]:text-xs [&_a]:h-9 [&_a]:min-h-9 [&_a]:px-3 [&_a]:text-xs">
        {!member.is_archived && canLinkAccount && (member.account_status === "no_account" ? <Button asChild size="sm"><Link preserveContext href={`/portal/members/invite?memberId=${member.id}&returnTo=${encodeURIComponent(returnTo)}`}><MailPlus />Connect Email</Link></Button> : <DisconnectMemberButton memberId={member.id} memberName={name} boxed />)}
        {canArchive && <MemberArchiveControl memberId={member.id} memberName={name} archived={member.is_archived} departed={Boolean(member.departed_at)} />}
      </div>
    </div>
  </details>;
}
