"use server";

import { getPortalBranchId, selectPortalBranches } from "@/lib/portal-branch-server";
import { getHistoricalRecordBranches } from "@/lib/historical-records";
import { createAdminClient } from "@/lib/supabase/admin";
import { requireContributionsPermission } from "./access";
import { loadContributionListPage } from "./list-data";
import type { ContributionListQuery } from "./list-query";

export async function refreshContributionList(query: ContributionListQuery, requestedBranch = "all") {
  const access = await requireContributionsPermission("contributions.view");
  const admin = createAdminClient();
  const [branches, branchId] = await Promise.all([
    getHistoricalRecordBranches(access, admin).then(selectPortalBranches), getPortalBranchId(),
  ]);
  const selected = branchId ?? requestedBranch;
  if (selected !== "all" && !branches.some(branch => branch.id === selected)) throw new Error("Branch is outside your access.");
  return loadContributionListPage(admin, access, selected === "all" ? branches : branches.filter(branch => branch.id === selected), query, selected);
}
