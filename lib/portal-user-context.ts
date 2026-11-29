import "server-only";

import { cache } from "react";
import { getActiveAccount, getCurrentUserRoleLinks } from "@/lib/auth";
import { getPortalBranchContext } from "@/lib/portal-branch-server";

export type PortalUserContext = {
  displayName: string;
  roles: { key: string; displayName: string }[];
  branches: string[];
  hasAllBranches: boolean;
};

const loadPortalUserContext = cache(async (
  userId: string,
  fallbackName: string,
): Promise<PortalUserContext> => {
  const account = await getActiveAccount();
  if (!account || account.user.id !== userId) throw new Error("Unable to load account context.");
  const roleLinks = await getCurrentUserRoleLinks(userId);

  const roleMap = new Map<string, string>();
  for (const role of roleLinks) {
    roleMap.set(role.key, role.displayName?.trim() || formatRole(role.key));
  }
  const roles = [...roleMap].map(([key, displayName]) => ({ key, displayName }));
  const hasAllBranches = roles.some((role) => role.key === "system_admin");

  // The shell already resolves this request-local scope for its branch picker.
  // Reuse it instead of fetching the same assignments again for identity text.
  const branches = hasAllBranches ? [] : [...new Set((await getPortalBranchContext()).branches
    .filter(branch => branch.isActive).map(branch => branch.name))].sort((a,b) => a.localeCompare(b));

  return {
    displayName: account.profile.display_name?.trim() || fallbackName,
    roles,
    branches,
    hasAllBranches,
  };
});

export function getPortalUserContext(userId: string, fallbackName: string) {
  return loadPortalUserContext(userId, fallbackName);
}

function formatRole(key: string) {
  return key.split("_").map((part) => part.charAt(0).toUpperCase() + part.slice(1)).join(" ");
}
