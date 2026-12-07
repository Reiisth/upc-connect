import "server-only";

import { redirect } from "next/navigation";
import { getUserBranchScope } from "@/lib/branch-access";
import { requireAdministrationPermission } from "../access";

export async function requireLandingPageAdmin() {
  const access = await requireAdministrationPermission("administration.view");
  if (!(await getUserBranchScope(access.user.id)).isSystemAdmin) redirect("/access-denied");
}
