import "server-only";

import { getUserBranchScope } from "@/lib/branch-access";
import { requirePermission } from "@/lib/permissions-server";
import { hasPermission } from "@/lib/permissions";
import { createAdminClient } from "@/lib/supabase/admin";
import { manilaDate } from "./calculate";
import { cutoffDate, recordsCutoff } from "@/lib/records-cutoff";
import type { InactivityBranch, InactivityMemberRow } from "./presentation";

type QueryPage<T> = PromiseLike<{
  data: T[] | null;
  error: { message: string } | null;
}>;

/** Explicit pagination prevents the API row cap from truncating history. */
async function allRows<T>(page: (from: number, to: number) => QueryPage<T>): Promise<T[]> {
  const rows: T[] = [];
  const size = 500;
  for (let from = 0; ; from += size) {
    const { data, error } = await page(from, from + size - 1);
    if (error) throw new Error(error.message);
    rows.push(...(data ?? []));
    if (!data || data.length < size) return rows;
  }
}

/** The database checks the actor and home branch before returning compact summaries. */
export async function getBranchMemberInactivity(branchId: string): Promise<InactivityMemberRow[]> {
  const access = await requirePermission("inactivity.view");
  const scope = await getUserBranchScope(access.user.id);
  if (!scope.branchIds.includes(branchId)) {
    throw new Error("You can only view inactivity for accessible active branches.");
  }

  const admin = createAdminClient();
  const { data, error } = await admin.rpc("get_branch_member_inactivity", {
    p_actor_id: access.user.id,
    p_branch_id: branchId,
    p_today: cutoffDate(manilaDate(new Date())),
  });
  if (error || !Array.isArray(data)) {
    console.error("Inactivity summary request failed.", { code: error?.code, branchId });
    throw new Error("Unable to load branch inactivity.");
  }
  let rows = data as InactivityMemberRow[];
  if (recordsCutoff()) {
    const eligible = await allRows((from, to) => admin.from("members").select("id")
      .eq("church_branch_id", branchId).order("id").range(from, to));
    const ids = new Set(eligible.map(member => member.id));
    rows = rows.filter(row => ids.has(row.memberId));
  }
  if (!rows.length || !hasPermission(access.permissions, "follow_ups.view")) return rows;
  const cases = await allRows((from, to) => admin.from("member_follow_up_cases")
    .select("id,member_id").eq("church_branch_id", branchId).is("closed_at", null).order("member_id").range(from, to));
  const byMember = new Map(cases.map(item => [item.member_id, item.id]));
  return rows.map(row => ({ ...row, activeFollowUpCaseId: byMember.get(row.memberId) }));
}

/** Branch choices and UI capabilities come from the current account, never roles in this module. */
export async function getInactivityBranchOptions(): Promise<{
  branches: InactivityBranch[];
  canManageSettings: boolean;
  canCreateFollowUps: boolean;
  canViewFollowUps: boolean;
  canViewAttendance: boolean;
  canViewMemberStatus: boolean;
  canUpdateMemberStatus: boolean;
}> {
  const access = await requirePermission("inactivity.view");
  const scope = await getUserBranchScope(access.user.id);
  const canManageSettings = hasPermission(access.permissions, "inactivity.manage_settings");
  const followUpCapabilities = {
    canCreateFollowUps: hasPermission(access.permissions, "follow_ups.create"),
    canViewFollowUps: hasPermission(access.permissions, "follow_ups.view"),
    canViewAttendance: hasPermission(access.permissions, "attendance.view"),
    canViewMemberStatus: hasPermission(access.permissions, "members.view"),
    canUpdateMemberStatus: hasPermission(access.permissions, "members.update"),
  };
  if (scope.branchIds.length === 0) return { branches: [], canManageSettings, ...followUpCapabilities };
  const admin = createAdminClient();
  const branches = await allRows((from, to) => admin.from("church_branches")
    .select("id, name, code, inactivity_threshold_weeks")
    .in("id", scope.branchIds).eq("is_active", true)
    .order("name").order("id").range(from, to));
  return {
    branches: branches.map((branch) => ({
      id: branch.id, name: branch.name, code: branch.code,
      inactivityThresholdWeeks: branch.inactivity_threshold_weeks,
    })),
    canManageSettings,
    ...followUpCapabilities,
  };
}
