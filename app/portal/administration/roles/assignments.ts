import "server-only";

import { notFound, redirect } from "next/navigation";
import { getAccountTargetScopes } from "@/app/portal/accounts/target-scope";
import { getUserBranchScope } from "@/lib/branch-access";
import { hasPermission, hasAnyPermission, type PermissionCollection } from "@/lib/permissions";
import { getPortalBranchId } from "@/lib/portal-branch-server";
import { createAdminClient } from "@/lib/supabase/admin";
import { readAllPages, readIdBatches } from "@/lib/supabase/read-all-pages";
import { requireAdministrationPermission } from "../access";

export function canViewRoleAssignments(permissions: PermissionCollection, staff: boolean) {
  return hasPermission(permissions, "roles.view") && (staff
    ? hasAnyPermission(permissions, ["accounts.view", "accounts.manage_branch_access"])
    : hasPermission(permissions, "accounts.view"));
}

export function requireRoleAssignmentsAccess() {
  return requireAdministrationPermission("roles.view");
}

export async function loadRoleAssignments(access: Awaited<ReturnType<typeof requireRoleAssignmentsAccess>>, roleId: string) {
  const admin = createAdminClient();
  const { data: role, error } = await admin.from("roles").select("id,key,name,display_name,is_staff,is_active").eq("id", roleId).maybeSingle();
  if (error) throw new Error("Unable to load role assignments.");
  if (!role) notFound();
  if (!canViewRoleAssignments(access.permissions, role.is_staff)) redirect("/access-denied");

  const [scope, branchId, assignments] = await Promise.all([
    getUserBranchScope(access.user.id),
    getPortalBranchId(),
    readAllPages((from, to) => admin.from("user_roles").select("user_id").eq("role_id", roleId).order("user_id").range(from, to)),
  ]);
  const targets = await getAccountTargetScopes(scope, admin);
  const ids = [...new Set(assignments.map(row => row.user_id))].filter(id => {
    const target = targets.get(id);
    return role.is_staff ? target?.canViewStaff : target?.canViewMembers;
  });
  const visibleMemberBranches = branchId ? [branchId] : scope.branchIds;
  const canReadMembers = hasPermission(access.permissions, "accounts.view");
  const linkedMembers = canReadMembers ? (await Promise.all(
    Array.from({ length: Math.ceil(ids.length / 100) }, (_, index) =>
      readAllPages((from, to) => {
        const query = admin.from("account_members")
          .select("user_id, members!inner(first_name,middle_name,last_name,church_branch_id)")
          .eq("relationship", "member").in("user_id", ids.slice(index * 100, (index + 1) * 100)).order("id");
        if (branchId || !scope.isSystemAdmin) query.in("members.church_branch_id", visibleMemberBranches);
        return query.range(from, to);
      }),
    ),
  )).flat() : [];
  const membersByAccount = new Map<string, string[]>();
  for (const link of linkedMembers) {
    if (!targets.get(link.user_id)?.canViewMembers) continue;
    const member = Array.isArray(link.members) ? link.members[0] : link.members;
    if (!member) continue;
    const name = [member.first_name, member.middle_name, member.last_name].filter(Boolean).join(" ");
    const names = membersByAccount.get(link.user_id) ?? [];
    names.push(name);
    membersByAccount.set(link.user_id, names);
  }

  let selectedIds = ids;
  if (branchId && role.is_staff && role.key !== "system_admin") {
    const branchAssignments = await readAllPages((from, to) => admin.from("user_branch_access")
      .select("user_id").eq("church_branch_id", branchId).order("user_id").range(from, to));
    const branchAccounts = new Set(branchAssignments.map(row => row.user_id));
    selectedIds = ids.filter(id => branchAccounts.has(id));
  } else if (branchId && !role.is_staff) {
    selectedIds = ids.filter(id => membersByAccount.has(id));
  }

  const profiles = await readIdBatches(selectedIds, batch =>
    admin.from("profiles").select("id,display_name").in("id", batch),
  );
  if (profiles.error) throw new Error("Unable to load assigned accounts.");
  const accounts = (profiles.data ?? []).map(profile => {
    const members = membersByAccount.get(profile.id) ?? [];
    return {
      id: profile.id,
      name: profile.display_name?.trim() || members[0] || "Unnamed account",
      members,
    };
  });
  return { role, accounts };
}
