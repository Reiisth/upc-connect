import "server-only";
import { cache } from "react";

import { createClient } from "@/lib/supabase/server";
import { getActiveAccount, getCurrentUserRoleLinks } from "@/lib/auth";

export type BranchScope = {
  branchIds: string[];
  isSystemAdmin: boolean;
};

/**
 * Resolve the authenticated user's branch scope without deciding whether
 * they have permission to use a particular module.
 *
 * system_admin is intentionally special-cased here only because that role
 * has global branch scope. Operational authorization remains permission-based
 * in the modules that have migrated to permissions.
 */
export const getUserBranchScope = cache(async function getUserBranchScope(
  userId: string,
): Promise<BranchScope> {
  const account = await getActiveAccount();
  if (!account || account.user.id !== userId) return { branchIds: [], isSystemAdmin: false };
  const supabase = await createClient();
  const isSystemAdmin = (await getCurrentUserRoleLinks(userId)).some(role => role.key === "system_admin");

  if (isSystemAdmin) {
    const { data: branches, error: branchError } = await supabase
      .from("church_branches")
      .select("id")
      .eq("is_active", true);

    if (branchError) {
      throw new Error(branchError.message);
    }

    return {
      branchIds: (branches ?? []).map((branch) => branch.id),
      isSystemAdmin: true,
    };
  }

  const { data: assignments, error: assignmentError } = await supabase
    .from("user_branch_access")
    .select("church_branch_id")
    .eq("user_id", userId);

  if (assignmentError) {
    throw new Error(assignmentError.message);
  }

  return {
    branchIds: (assignments ?? []).map(
      (assignment) => assignment.church_branch_id,
    ),
    isSystemAdmin: false,
  };
});
