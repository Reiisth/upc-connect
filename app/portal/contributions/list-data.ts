import "server-only";
import type { createAdminClient } from "@/lib/supabase/admin";
import type { ContributionAccess } from "./access";
import { CONTRIBUTION_PAGE_SIZE, normalizeContributionListQuery, type ContributionListPage, type ContributionListQuery } from "./list-query";
import { loadContributionRecords } from "./data";
import type { ContributionWorkingSet } from "./local-list";
import type { ContributionBranch } from "./types";
import { recordsCutoff } from "@/lib/records-cutoff";

/** The branch list must be resolved from the current actor's historical receiving scope. */
export async function loadContributionListPage(admin: ReturnType<typeof createAdminClient>, access: ContributionAccess,
  branches: ContributionBranch[], input: ContributionListQuery, branchId: string): Promise<ContributionListPage> {
  const query = normalizeContributionListQuery(input);
  const { data, error } = await admin.rpc(query.excludeServiceTied ? "get_standalone_contribution_list_page" : "get_contribution_list_page", {
    p_actor_id: access.user.id, p_branch_ids: branches.map(branch => branch.id),
    p_from: query.from, p_to: query.to, p_search: query.search,
    p_type: query.typeFilter, p_payment: query.paymentFilter, p_sort: query.sort,
    p_page: query.page, p_page_size: CONTRIBUTION_PAGE_SIZE,
  });
  if (error || !data || !Array.isArray(data.records) || !data.summary) throw new Error("Unable to load contributions. Try again.");
  if (recordsCutoff()) {
    // The list RPC's reset-filter bounds use its full, unbounded table.
    // Read actual extrema through the same cutoff as the visible records.
    const bounds = await Promise.all([true, false].map(ascending => admin.from("financial_contributions")
      .select("contribution_date").in("church_branch_id", branches.map(branch => branch.id))
      .order("contribution_date", { ascending }).limit(1).maybeSingle()));
    if (bounds.some(result => result.error)) throw new Error("Unable to load contribution date bounds.");
    data.dateBounds = { from: bounds[0].data?.contribution_date ?? null, to: bounds[1].data?.contribution_date ?? null };
  }
  return { ...data, query, branchId } as ContributionListPage;
}

export async function loadContributionWorkingSet(
  admin: ReturnType<typeof createAdminClient>, branches: ContributionBranch[], initialPage: ContributionListPage,
): Promise<ContributionWorkingSet | null> {
  const from = initialPage.summary.comparison?.from ?? initialPage.query.from;
  const to = initialPage.query.to;
  try {
    const records = await loadContributionRecords(admin, branches, { from, to, limit: 2501 });
    return records && { from, to, records };
  } catch {
    return null;
  }
}
