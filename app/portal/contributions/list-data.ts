import "server-only";
import type { createAdminClient } from "@/lib/supabase/admin";
import type { ContributionAccess } from "./access";
import { CONTRIBUTION_PAGE_SIZE, normalizeContributionListQuery, type ContributionListPage, type ContributionListQuery } from "./list-query";
import type { ContributionBranch } from "./types";

/** The branch list must be resolved from the current actor's historical receiving scope. */
export async function loadContributionListPage(admin: ReturnType<typeof createAdminClient>, access: ContributionAccess,
  branches: ContributionBranch[], input: ContributionListQuery, branchId: string): Promise<ContributionListPage> {
  const query = normalizeContributionListQuery(input);
  const { data, error } = await admin.rpc("get_contribution_list_page", {
    p_actor_id: access.user.id, p_branch_ids: branches.map(branch => branch.id),
    p_from: query.from, p_to: query.to, p_search: query.search,
    p_type: query.typeFilter, p_payment: query.paymentFilter, p_sort: query.sort,
    p_page: query.page, p_page_size: CONTRIBUTION_PAGE_SIZE,
  });
  if (error || !data || !Array.isArray(data.records) || !data.summary) throw new Error("Unable to load contributions. Try again.");
  return { ...data, query, branchId } as ContributionListPage;
}
