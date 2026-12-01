import { getAuthUsersByIds } from "../../accounts/auth-users";
import { readAllPages, readIdBatches } from "@/lib/supabase/read-all-pages";

import { PageContainer } from "@/components/ui/page-container";
import { PageHeader } from "@/components/ui/page-header";

import { getAccountTargetScopes } from "../../accounts/target-scope";
import { createAdminClient } from "@/lib/supabase/admin";
import { connectMembersToAccount } from "../actions";
import { unstable_rethrow } from "next/navigation";
import { MemberConnectionValidationError, type MemberConnectionResult } from "@/lib/member-connection";
import { accountConnectionNavigation } from "@/lib/account-connection-navigation";
import { requireMembersPermission } from "../access";
import { getAccessibleActiveBranches } from "../../services/access";
import InviteMembersForm from "./InviteMembersForm";

type InviteMember = {
  id: string;
  first_name: string;
  middle_name: string | null;
  last_name: string;
  account_status: string;
};

export default async function InviteMembersPage({
  searchParams,
}: {
  searchParams: Promise<{
    memberId?: string;
    email?: string;
    returnTo?: string;
  }>;
}) {
  const access = await requireMembersPermission(
    "members.link_account",
  );
  const { memberId, email, returnTo } = await searchParams;
  const navigation = accountConnectionNavigation(returnTo);

  const admin = createAdminClient();
  const branches = await getAccessibleActiveBranches(
    access,
    admin,
  );
  const branchIds = branches.map((branch) => branch.id);

  let members: InviteMember[] = [];

  if (branchIds.length > 0) {
    const candidates = await readAllPages((from, to) => admin.from("members")
      .select("id, first_name, middle_name, last_name, account_status")
      .in("church_branch_id", branchIds)
      .eq("account_status", "no_account")
      .eq("is_archived", false)
      .order("last_name").order("id").range(from, to));
    const { data: links, error } = await readIdBatches(candidates.map(member => member.id), ids =>
      admin.from("account_members").select("member_id").in("member_id", ids).eq("relationship", "member"));
    if (error) throw new Error("Unable to load available member profiles.");
    const connectedIds = new Set((links ?? []).map(link => link.member_id));
    members = candidates.filter(member => !connectedIds.has(member.id));
  }

  const targets = await getAccountTargetScopes(access, admin);
  const visibleIds = [...targets.values()]
    .filter(target => target.canViewMembers || target.canViewStaff)
    .map(target => target.userId);
  const accounts = await getAuthUsersByIds(admin, visibleIds);
  const emailAccounts = [...accounts.values()].flatMap(user => user.email ? [{ email: user.email, id: user.id }] : []);
  const existingEmails = emailAccounts.map(account => account.email).sort((a, b) => a.localeCompare(b));

  async function loadConnectedMembers(value: string): Promise<string[] | null> {
    "use server";

    if (typeof value !== "string" || value.length > 254) return null;
    const lookupAccess = await requireMembersPermission("members.link_account");
    const normalized = value.trim().toLowerCase();
    const account = emailAccounts.find(item => item.email.toLowerCase() === normalized);
    if (!account) return null;
    const lookupAdmin = createAdminClient();
    const scopes = await getAccountTargetScopes(lookupAccess, lookupAdmin, account.id);
    const scope = scopes.get(account.id);
    if ((!scope?.canViewMembers && !scope?.canViewStaff) || (!lookupAccess.isSystemAdmin && !lookupAccess.branchIds.length)) return null;
    const { data, error } = await lookupAdmin.auth.admin.getUserById(account.id);
    if (error || data.user?.email?.toLowerCase() !== normalized) return null;
    const links = await readAllPages((from, to) => {
      let query = lookupAdmin.from("account_members")
        .select("member_id, members!inner(first_name, middle_name, last_name, church_branch_id)")
        .eq("user_id", account.id).eq("relationship", "member");
      if (!lookupAccess.isSystemAdmin) query = query.in("members.church_branch_id", lookupAccess.branchIds);
      return query.order("member_id").range(from, to);
    });
    return links.flatMap(link => {
      const member = Array.isArray(link.members) ? link.members[0] : link.members;
      return member ? [[member.first_name, member.middle_name, member.last_name].filter(Boolean).join(" ")] : [];
    }).sort((a, b) => a.localeCompare(b));
  }

  async function action(formData: FormData): Promise<MemberConnectionResult> {
    "use server";

    const email = String(formData.get("email") ?? "").trim();

    const memberIds = formData
      .getAll("member_ids")
      .map((value) => String(value));

    try {
      const redirectTo = await connectMembersToAccount(memberIds, email, memberId);
      return { redirectTo: returnTo ? navigation.backHref : redirectTo };
    } catch (error) {
      unstable_rethrow(error);
      return { error: error instanceof MemberConnectionValidationError ? error.message : "Unable to connect these members. Please try again." };
    }
  }

  return (
    <PageContainer className="max-w-5xl">
      <PageHeader {...navigation}
        inTopBar
        title="Connect Members to Account" />
        <InviteMembersForm
          key={`${memberId ?? ""}:${email ?? ""}`}
          members={members}
          existingEmails={existingEmails}
          loadConnectedMembers={loadConnectedMembers}
          defaultEmail={email ?? ""}
          defaultMemberId={memberId}
          action={action}
        />
    </PageContainer>
  );
}
