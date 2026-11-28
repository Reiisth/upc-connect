import "server-only";
import { requirePermission } from "@/lib/permissions-server";
import { getUserBranchScope } from "@/lib/branch-access";
import { getPortalBranchId } from "@/lib/portal-branch-server";
import { hasPermission, type PermissionCollection } from "@/lib/permissions";
import { isImportKind, type ImportKind } from "./catalog";

export function canImportKind(permissions: PermissionCollection, kind: ImportKind) {
  return isImportKind(kind) && hasPermission(permissions, "administration.import_data");
}

export async function requireImportAccess(kind?: ImportKind) {
  const access = await requirePermission("administration.import_data");
  if (kind && !canImportKind(access.permissions, kind)) throw new Error("Your account cannot import this record type.");
  const scope = await getUserBranchScope(access.user.id);
  const branchId = await getPortalBranchId();
  if (!branchId) throw new Error("Choose one branch in the top bar before importing.");
  if (!scope.isSystemAdmin && !scope.branchIds.includes(branchId)) throw new Error("The selected branch is outside your access.");
  return { ...access, scope, branchId };
}
