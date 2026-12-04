import { memberNameSortKey } from "@/lib/member-name";
import { getPortalBranchId } from "@/lib/portal-branch-server";
import Link from "@/components/ui/intent-link";
import { Button } from "@/components/ui/button";
import { PageSkeleton } from "@/components/ui/page-skeleton";
import { PageContainer } from "@/components/ui/page-container";
import { PageHeader } from "@/components/ui/page-header";

import MemberAccountsTable from "./MemberAccountsTable";
import { UserPlus } from "lucide-react";
import AccountsTabs from "../AccountsTabs";
import { Suspense } from "react";

import { createAdminClient } from "@/lib/supabase/admin";
import { getAuthUsersByIds } from "../auth-users";
import { hasPermission } from "@/lib/permissions";
import { getAccountTargetScopes } from "../target-scope";
import { requireAccountsPermission } from "../access";

export default function MemberAccountsPage() {
  return (
    <Suspense fallback={<PageSkeleton showHeader={false} kind="table" fields={6} metrics={0} columns={5} label="accounts members" />}>
      <MemberAccountsContent />
    </Suspense>
  );
}

async function MemberAccountsContent() {
  const access = await requireAccountsPermission("accounts.view");
  const admin = createAdminClient();
  const targets = await getAccountTargetScopes(access, admin);
  const visibleIds = [...targets.values()].filter((target) => target.canViewMembers).map((target) => target.userId);

  let linksQuery = admin
    .from("account_members")
    .select(`
      user_id,
      member_id,
      members!inner (
        id,
        first_name,
        middle_name,
        last_name,
        church_branch_id
      )
    `)
    .eq("relationship", "member").in("user_id", visibleIds);
  if (!access.isSystemAdmin) linksQuery = linksQuery.in("members.church_branch_id", access.branchIds);
  const selectedBranch = await getPortalBranchId();
  if (selectedBranch) linksQuery = linksQuery.eq("members.church_branch_id",selectedBranch);
  const { data: links, error } = await linksQuery;

  if (error) {
    throw new Error(error.message);
  }

  const accountMap = new Map<
    string,
    {
      userId: string;
      members: string[];
      memberSortNames: string[];
      branchIds: Set<string>;
    }
  >();

  for (const link of links ?? []) {
    const member = Array.isArray(link.members)
      ? link.members[0]
      : link.members;

    if (!member) {
      if (process.env.NODE_ENV !== "production") {
        console.warn(
          "[Member Accounts] Skipping an account_members row without a related member record.",
          {
            userId: link.user_id,
            memberId: link.member_id,
          },
        );
      }

      continue;
    }

    const fullName = [
      member.first_name,
      member.middle_name,
      member.last_name,
    ]
      .filter(Boolean)
      .join(" ");

    const existing = accountMap.get(link.user_id);

    if (existing) {
      existing.members.push(fullName);
      existing.memberSortNames.push(memberNameSortKey(fullName,member.last_name));
      if (member.church_branch_id) existing.branchIds.add(member.church_branch_id);
    } else {
      accountMap.set(link.user_id, {
        userId: link.user_id,
        members: [fullName],
        memberSortNames: [memberNameSortKey(fullName,member.last_name)],
        branchIds: new Set(member.church_branch_id ? [member.church_branch_id] : []),
      });
    }
  }

  const accountIds = [...accountMap.keys()];
  const [authUsers, profileResult] = await Promise.all([
    getAuthUsersByIds(admin, accountIds),
    accountIds.length
      ? admin.from("profiles").select("id, archived_at").in("id", accountIds)
      : Promise.resolve({ data: [], error: null }),
  ]);
  if (profileResult.error) throw new Error(profileResult.error.message);
  const profiles = new Map(
    (profileResult.data ?? []).map((profile) => [profile.id, profile]),
  );

  const accounts = [...accountMap.values()].map((account) => {
    const user = authUsers.get(account.userId);
    const profile = profiles.get(account.userId);
    if (!user || !profile) throw new Error("Unable to load account.");
    return {
      userId: account.userId,
      email: user.email ?? "—",
      members: account.members,
      memberSortNames: account.memberSortNames,
      branchIds: [...account.branchIds],
      archivedAt: profile.archived_at,
      canChangeAccount: targets.get(account.userId)?.canChangeAccount ?? false,
    };
  });

  const canArchive = hasPermission(
    access.permissions,
    "accounts.archive",
  );
  const canRestore = hasPermission(
    access.permissions,
    "accounts.restore",
  );
  const canLinkAccount = hasPermission(
    access.permissions,
    "members.link_account",
  );

  return (
    <PageContainer>
      <PageHeader variant="overview"
        title="Member Accounts"

      />



      {/* TABLE */}
      <MemberAccountsTable actions={canLinkAccount ? <Button asChild><Link preserveContext href="/portal/members/invite?returnTo=/portal/accounts/members"><UserPlus aria-hidden="true" />New Member Account</Link></Button> : undefined} introduction={<AccountsTabs permissions={access.permissions} />}
        accounts={accounts}
        canArchive={canArchive}
        canRestore={canRestore}
        canLinkAccount={canLinkAccount}
      />
    </PageContainer>
  );
}
