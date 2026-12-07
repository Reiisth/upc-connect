import { safeListReturnHref } from "@/lib/list-context-navigation";
import Loading from "./loading";
import { BranchCard } from "@/components/ui/branch-card";
import { MemberAvatar } from "@/components/ui/member-avatar";
import Link from "@/components/ui/intent-link";
import { Suspense } from "react";
import { ExternalLink, Mail, UserPlus, UsersRound } from "lucide-react";
import { redirect } from "next/navigation";
import { PageContainer } from "@/components/ui/page-container";
import { PageHeader } from "@/components/ui/page-header";
import { Card, CardContent, CardTitle, standardCardPadding } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { StatusBadge } from "@/components/ui/status-badge";
import { EmptyState } from "@/components/ui/empty-state";

import { createAdminClient } from "@/lib/supabase/admin";
import { hasPermission } from "@/lib/permissions";
import { DisconnectMemberButton } from "../../members/DisconnectMemberButton";
import { requireAccountTarget } from "../target-scope";
import { requireAccountsPermission } from "../access";

export default function AccountDetailsPage({
  params, searchParams,
}: {
  params: Promise<{ userId: string }>;
  searchParams?: Promise<{ returnTo?: string | string[] }>;
}) {
  return (
    <Suspense fallback={<Loading />}>
      <AccountDetailsContent params={params} searchParams={searchParams} />
    </Suspense>
  );
}

async function AccountDetailsContent({
  params, searchParams,
}: {
  params: Promise<{ userId: string }>;
  searchParams?: Promise<{ returnTo?: string | string[] }>;
}) {
  const access = await requireAccountsPermission("accounts.view");
  const returnTo = (await searchParams)?.returnTo;
  const memberAccountsHref = safeListReturnHref("/portal/accounts/members", returnTo);
  const canLinkMembers = hasPermission(
    access.permissions,
    "members.link_account",
  );

  const { userId } = await params;

  const admin = createAdminClient();
  await requireAccountTarget(access, admin, userId, "members");

  const { data: authData, error: authError } =
    await admin.auth.admin.getUserById(userId);

  if (authError || !authData.user) {
    redirect("/portal/accounts");
  }

  let linksQuery = admin
    .from("account_members")
    .select(`
      member_id,
      members!inner (
        id,
        first_name,
        middle_name,
        last_name,
        account_status,
        profile_status,
        member_status,
        church_branch_id
      )
    `)
    .eq("user_id", userId)
    .eq("relationship", "member");
  if (!access.isSystemAdmin) linksQuery = linksQuery.in("members.church_branch_id", access.branchIds);
  const { data: links, error: linksError } = await linksQuery;

  if (linksError) {
    throw new Error(linksError.message);
  }

  return (
    <PageContainer className="max-w-4xl">
      <PageHeader backHref={memberAccountsHref} backLabel="Back to Member Accounts" inTopBar title="Account Details" />

      <BranchCard context={
        <div className="flex min-w-0 items-center gap-3 sm:gap-4">
          <Mail className="size-7 shrink-0 text-[#365FA6] sm:size-8 lg:size-9" aria-hidden="true" />
          <h2 className="min-w-0 break-words font-body text-lg font-semibold leading-tight tracking-tight text-[#203264] sm:text-xl">
            {authData.user.email ?? "Account email unavailable"}
          </h2>
        </div>
      } actionsLabel="Account actions" actions={canLinkMembers && (
          <Button asChild size="sm" className="shrink-0">
            <Link preserveContext href={`/portal/members/invite?email=${encodeURIComponent(authData.user.email ?? "")}&returnTo=${encodeURIComponent(`/portal/accounts/${userId}`)}`}>
              <UserPlus aria-hidden="true" />Link Members
            </Link>
          </Button>
      )
      } />

      <Card>
        <CardContent className={standardCardPadding}>
          <CardTitle className="flex items-center gap-2 border-b border-slate-200 pb-2 text-base">
            <UsersRound className="size-4 text-[#365FA6]" aria-hidden="true" />
            <h2>Linked Member Profiles</h2>
          </CardTitle>

          {links?.length ? (
            <div className="divide-y divide-slate-100">
              {links.map((link) => {
                const member = Array.isArray(link.members) ? link.members[0] : link.members;
                if (!member) return null;
                const fullName = [member.first_name, member.middle_name, member.last_name].filter(Boolean).join(" ");
                const accountLabel = member.account_status === "connected" ? "Connected" : member.account_status === "invited" ? "Invited" : "No Account";
                return (
                  <div key={member.id} className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 py-3">
                    <div className="flex min-w-0 flex-1 items-center gap-3">
                      <MemberAvatar name={fullName} status={member.member_status}
                        showStatus={member.member_status === "active" || member.member_status === "inactive"} />
                      <div className="min-w-0">
                        {hasPermission(access.permissions, "members.view") ? (
                          <Link preserveContext href={`/portal/members/${member.id}`} className="inline-flex max-w-full items-center gap-1.5 font-medium text-[#203264] hover:underline">
                            <span className="min-w-0 break-words">{fullName}</span><ExternalLink className="size-3.5 shrink-0" aria-hidden="true" />
                          </Link>
                        ) : <p className="break-words font-medium text-[#203264]">{fullName}</p>}
                        <div className="mt-1.5 flex flex-wrap gap-1.5">
                          <StatusBadge variant={member.account_status === "connected" ? "success" : member.account_status === "invited" ? "warning" : "muted"}>{accountLabel}</StatusBadge>
                          <StatusBadge variant={member.profile_status === "completed" ? "success" : "muted"}>
                            {member.profile_status === "completed" ? "Completed" : "Incomplete"}
                          </StatusBadge>
                        </div>
                      </div>
                    </div>
                    {canLinkMembers && (
                      <div className="shrink-0">
                        <DisconnectMemberButton memberId={member.id} memberName={fullName} />
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          ) : (
            <EmptyState className="mt-4" icon={<UsersRound className="h-5 w-5" />} title="No linked member profiles" />
          )}
        </CardContent>
      </Card>
    </PageContainer>
  );
}
