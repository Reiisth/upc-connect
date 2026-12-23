import { getPortalBranchId } from "@/lib/portal-branch-server";
import "server-only";
import { cache } from "react";
import { requirePermission } from "@/lib/permissions-server";
import { getUserBranchScope } from "@/lib/branch-access";
import { createAdminClient } from "@/lib/supabase/admin";
import { analyticsToday, resolveAnalyticsDateRange, validateAnalyticsGrouping } from "./date-range";
import { assembleAnalytics, emptyAnalyticsAggregates } from "./assemble";
import { recordsCutoff, cutoffExclusiveInstant } from "@/lib/records-cutoff";
import { cutoffMembership, cutoffMonitoring, type CutoffMember } from "./cutoff";
import { manilaDateFromTimestamp } from "@/lib/inactivity/calculate";
import type { ContributorTotals, ContributorAverages } from "./types";
import type { AnalyticsAggregates, AnalyticsBranch, AnalyticsOverview, AnalyticsRequest, MemberStatusHistory, MostAttendedService, DepartmentMemberCount, InactivityTotals } from "./types";

type Page<T> = PromiseLike<{ data: T[] | null; error: { message: string } | null }>;
async function allRows<T>(page: (from: number, to: number) => Page<T>): Promise<T[]> {
  const rows: T[] = [];
  for (let from = 0; ; from += 500) {
    const { data, error } = await page(from, from + 499);
    if (error) throw error;
    rows.push(...data ?? []);
    if (!data || data.length < 500) return rows;
  }
}

/** Shared only within a server render; both public reads require Reports permission. */
const getAnalyticsContext = cache(async () => {
  const access = await requirePermission("reports.view");
  try {
    const scope = await getUserBranchScope(access.user.id);
    const admin = createAdminClient();
    const ids = [...new Set(scope.branchIds)];
    const selectedBranch = await getPortalBranchId();
    // System administrators may select a closed branch for historical reporting.
    if (scope.isSystemAdmin && selectedBranch && !ids.includes(selectedBranch)) ids.push(selectedBranch);
    const rows = ids.length ? await allRows((from, to) => admin.from("church_branches")
      .select("id, name, code, is_active, inactivity_threshold_weeks").in("id", ids).order("id").range(from, to)) : [];
    const branches: AnalyticsBranch[] = rows.map((row) => ({ id: row.id, name: row.name, code: row.code,
      isActive: row.is_active, inactivityThresholdWeeks: row.inactivity_threshold_weeks }));
    return { admin, branches, branchIds: ids, actorId: access.user.id };
  } catch (error) {
    console.error("Analytics branch access failed", error);
    throw new Error("Unable to load reporting branch access. Please try again.");
  }
});

export async function getAnalyticsBranchOptions(): Promise<readonly AnalyticsBranch[]> {
  return (await getAnalyticsContext()).branches;
}

async function reportingScope(request: AnalyticsRequest) {
  const context = await getAnalyticsContext();
  const selected = await getPortalBranchId();
  if (selected && request.branchId && selected !== request.branchId) throw new Error("The current branch has changed. Refresh and try again.");
  const branchId = selected ?? request.branchId;
  if (branchId && !context.branchIds.includes(branchId)) throw new Error("The selected reporting branch is outside your access.");
  const ids = context.branches.filter(branch => !branchId || branch.id === branchId).map(branch => branch.id);
  const range = resolveAnalyticsDateRange(request.range, analyticsToday(new Date()));
  return { ...context, ids, range };
}

/** Earliest operational record in the authorized branches; birth dates are not reporting history. */
export async function getAnalyticsStartDate(branchId?: string): Promise<string> {
  const { admin, ids } = await reportingScope({ branchId });
  const today = analyticsToday(new Date());
  if (!ids.length) return today;
  const sources = [
    { table: "members", field: "created_at", branch: "church_branch_id", timestamp: true },
    { table: "services", field: "service_date", branch: "church_branch_id" },
    { table: "baptism_records", field: "baptism_date", branch: "church_branch_id" },
    { table: "financial_contributions", field: "contribution_date", branch: "church_branch_id" },
    { table: "member_follow_ups", field: "follow_up_date", branch: "church_branch_id" },
    { table: "member_migrations", field: "recorded_at", branch: "movement", timestamp: true },
    { table: "member_status_counts", field: "recorded_at", branch: "branch_id", timestamp: true },
  ];
  const dates = await Promise.all(sources.map(async source => {
    let query = admin.from(source.table).select(source.field).not(source.field, "is", null);
    query = source.branch === "movement" ? query.or(`from_branch_id.in.(${ids.join(",")}),to_branch_id.in.(${ids.join(",")})`) : query.in(source.branch, ids);
    const { data, error } = await query.order(source.field).limit(1).maybeSingle();
    if (error) throw new Error("Reporting history could not be loaded.");
    if (!data) return today;
    const value = (data as unknown as Record<string, unknown>)[source.field];
    if (typeof value !== "string") throw new Error("Reporting history date is unavailable.");
    const local = source.timestamp ? manilaDateFromTimestamp(value) : value;
    if (!local || !/^\d{4}-\d{2}-\d{2}$/.test(local)) throw new Error("Reporting history date is unavailable.");
    return local <= today ? local : today;
  }));
  return dates.sort()[0] ?? today;
}

/** Exact receiving-branch totals, independent of contributors' current membership. */
export async function getContributionContributorTotals(request: AnalyticsRequest = {}): Promise<ContributorTotals> {
  const { admin, ids, range } = await reportingScope(request);
  const totals: ContributorTotals = { member: "0.00", visitor: "0.00", anonymous: "0.00" };
  if (!ids.length) return totals;
  const { data, error } = await admin.rpc("get_module_summary", {
    p_module: "contributions", p_branch_ids: ids, p_from: range.from, p_to: range.to,
  });
  if (error || !Array.isArray(data?.breakdown)) throw new Error("Contribution breakdown could not be loaded.");
  for (const row of data.breakdown) {
    if (row.branchId !== null) continue;
    if (!["member", "visitor", "anonymous"].includes(row.label) || typeof row.value !== "string" || !/^\d+\.\d{2}$/.test(row.value)) {
      throw new Error("Contribution breakdown is unavailable.");
    }
    totals[row.label as keyof ContributorTotals] = row.value;
  }
  return totals;
}

/** Count each category's records, then divide integer centavos with half-up rounding. */
export async function getContributionContributorSummary(request: AnalyticsRequest = {}): Promise<{ totals: ContributorTotals; averages: ContributorAverages }> {
  const { admin, ids, range } = await reportingScope(request);
  const keys = ["member", "visitor", "anonymous"] as const;
  const averages: ContributorAverages = { member: null, visitor: null, anonymous: null };
  if (!ids.length) return { totals: { member: "0.00", visitor: "0.00", anonymous: "0.00" }, averages };
  const [totals, counts] = await Promise.all([
    getContributionContributorTotals(request),
    Promise.all(keys.map(type => admin.from("financial_contributions").select("id", { count: "exact", head: true })
      .in("church_branch_id", ids).eq("contributor_type", type).gte("contribution_date", range.from).lte("contribution_date", range.to))),
  ]);
  for (let index = 0; index < keys.length; index++) {
    const result = counts[index], key = keys[index];
    if (result.error || typeof result.count !== "number" || !Number.isSafeInteger(result.count) || result.count < 0) throw new Error("Contributor averages could not be loaded.");
    const cents = BigInt(totals[key].replace(".", ""));
    if (!result.count) {
      if (cents !== BigInt(0)) throw new Error("Contribution totals changed. Refresh and try again.");
      continue;
    }
    const divisor = BigInt(result.count), average = (cents + divisor / BigInt(2)) / divisor;
    averages[key] = `${average / BigInt(100)}.${String(average % BigInt(100)).padStart(2, "0")}`;
  }
  return { totals, averages };
}

/** No module-specific permission gates: Reports permission and scope are validated by the public entry points. */
const loadInactivityTotals = cache(async function loadInactivityTotals(actorId: string, branchKey: string, today: string): Promise<InactivityTotals[]> {
  const context = await getAnalyticsContext();
  if (context.actorId !== actorId) throw new Error("Reporting account changed.");
  const selected = new Set(branchKey.split(","));
  const branches = context.branches.filter(branch => selected.has(branch.id));
  if (branches.length !== selected.size) throw new Error("Reporting branch access changed.");
  const { admin } = context;
  const ids = branches.filter((branch) => branch.isActive).map((branch) => branch.id);
  if (!ids.length) return [];
  const { data, error } = await admin.rpc("get_report_monitoring_totals", {
    p_actor_id: actorId, p_branch_ids: ids, p_today: today,
  });
  if (error || !Array.isArray(data)) throw new Error("Attendance monitoring summary is unavailable.");
  if (recordsCutoff()) {
    // This metadata-only exception is scoped by the already-authorized IDs.
    // It is needed because the SQL monitoring population includes later registrations.
    const unfiltered = createAdminClient({ respectRecordsCutoff: false });
    const excluded = await allRows((from, to) => unfiltered.from("members")
      .select("church_branch_id,is_archived").in("church_branch_id", ids)
      .gte("created_at", cutoffExclusiveInstant()!).order("id").range(from, to));
    return cutoffMonitoring(data as InactivityTotals[], excluded, new Map(branches.filter(branch => branch.isActive).map(branch => [branch.id, branch.inactivityThresholdWeeks])));
  }
  return data as InactivityTotals[];
});

type MonitoringReads = Map<string, Promise<InactivityTotals[]>>;

export function getAnalyticsOverview(request: AnalyticsRequest = {}): Promise<AnalyticsOverview> {
  return loadAnalyticsOverview(request, new Map());
}

/** A dashboard comparison must not download the same current attendance twice. */
export function getAnalyticsOverviewPair(current: AnalyticsRequest, previous: AnalyticsRequest | null) {
  const monitoring: MonitoringReads = new Map();
  return Promise.allSettled([
    loadAnalyticsOverview(current, monitoring),
    previous ? loadAnalyticsOverview(previous, monitoring) : Promise.resolve(null),
  ]);
}

async function loadAnalyticsOverview(request: AnalyticsRequest, monitoring: MonitoringReads): Promise<AnalyticsOverview> {
  const context = await getAnalyticsContext();
  const selectedBranch = await getPortalBranchId();
  if (selectedBranch && request.branchId && selectedBranch !== request.branchId) throw new Error("The current branch has changed. Refresh and try again.");
  request = {...request, branchId: selectedBranch ?? request.branchId};
  const asOfDate = analyticsToday(new Date());
  const range = resolveAnalyticsDateRange(request.range, asOfDate);
  const grouping = request.grouping ?? "week";
  validateAnalyticsGrouping(grouping);
  if (request.branchId !== undefined && !context.branchIds.includes(request.branchId)) throw new Error("The selected reporting branch is outside your access.");
  try {
    const { admin } = context;
    const branches = request.branchId ? context.branches.filter((branch) => branch.id === request.branchId) : context.branches;
    if (request.branchId && !branches.length) throw new Error("Reporting branch no longer exists.");
    if (!branches.length) return assembleAnalytics({ aggregates: emptyAnalyticsAggregates(), branches, inactivity: [], range, grouping, asOfDate, inactiveMembers: 0 });
    const branchKey = branches.map(branch => branch.id).sort().join(",");
    const monitoringKey = `${context.actorId}:${branchKey}:${asOfDate}`;
    let monitoringRead = monitoring.get(monitoringKey);
    if (!monitoringRead) {
      monitoringRead = loadInactivityTotals(context.actorId, branchKey, asOfDate);
      monitoring.set(monitoringKey, monitoringRead);
    }
    // These are the two largest scans. Do not make monitoring compete with
    // current/comparison aggregations for the hosted database's limited CPU.
    const inactivityTotals = await monitoringRead;
    const [{ data, error }, memberTotal, inactiveTotal] = await Promise.all([
      admin.rpc("get_reports_analytics", { p_branch_ids: branches.map((branch) => branch.id), p_from: range.from, p_to: range.to, p_grouping: grouping, p_as_of: asOfDate }),
      admin.from("members").select("id", { count: "exact", head: true })
        .in("church_branch_id", branches.map(branch => branch.id))
        .eq("is_archived", false)
        .lte("created_at", `${range.to}T23:59:59.999999+08:00`),
      admin.from("members").select("id", { count: "exact", head: true })
        .in("church_branch_id", branches.map(branch => branch.id)).eq("is_archived", false).eq("member_status", "inactive"),
    ]);
    if (error) throw error;
    if (memberTotal.error) throw memberTotal.error;
    if (inactiveTotal.error) throw inactiveTotal.error;
    if (typeof inactiveTotal.count !== "number" || !Number.isSafeInteger(inactiveTotal.count) || inactiveTotal.count < 0) throw new Error("Inactive membership total is unavailable.");
    if (typeof memberTotal.count !== "number" || !Number.isSafeInteger(memberTotal.count) || memberTotal.count < 0) throw new Error("Membership total is unavailable.");
    if (!data || data.version !== 1) throw new Error("Analytics aggregation migration is unavailable or incompatible.");
    if (recordsCutoff()) {
      const members = await allRows((from, to) => admin.from("members")
        .select("id,church_branch_id,created_at,is_archived,member_status,first_attendance_date")
        .in("church_branch_id", branches.map(branch => branch.id)).order("id").range(from, to));
      Object.assign(data, cutoffMembership(members as CutoffMember[], branches.map(branch => branch.id), range, grouping));
    }
    return assembleAnalytics({ aggregates: data as AnalyticsAggregates, branches, inactivityTotals, range, grouping, asOfDate, membersAtEndDate: memberTotal.count, inactiveMembers: inactiveTotal.count });
  } catch (error) {
    console.error("Analytics load failed", error);
    throw new Error("Unable to load reporting data. Verify the analytics migration is applied and try again.");
  }
}

export async function getMemberStatusHistory(request: AnalyticsRequest = {}): Promise<MemberStatusHistory> {
  const context = await getAnalyticsContext();
  const selected = await getPortalBranchId();
  if (selected && request.branchId && selected !== request.branchId) throw new Error("The current branch has changed. Refresh and try again.");
  const branchId = selected ?? request.branchId;
  if (branchId && !context.branchIds.includes(branchId)) throw new Error("The selected reporting branch is outside your access.");
  const ids = context.branches.filter(branch => !branchId || branch.id === branchId).map(branch => branch.id);
  const range = resolveAnalyticsDateRange(request.range, analyticsToday(new Date()));
  const grouping = request.grouping ?? "week";
  validateAnalyticsGrouping(grouping);
  const { data, error } = await context.admin.rpc("get_member_status_history", {
    p_actor_id: context.actorId, p_branch_ids: ids, p_from: range.from, p_to: range.to, p_grouping: grouping,
  });
  if (error || !data || typeof data.trackingStartedAt !== "string" || !Array.isArray(data.points)) throw new Error("Member status history could not be loaded.");
  return data as MemberStatusHistory;
}

/** Read the highest stored count across all completed services in scope. */
export async function getMostAttendedService(request: AnalyticsRequest = {}): Promise<MostAttendedService | null> {
  const context = await getAnalyticsContext();
  const selected = await getPortalBranchId();
  if (selected && request.branchId && selected !== request.branchId) throw new Error("The current branch has changed. Refresh and try again.");
  const branchId = selected ?? request.branchId;
  if (branchId && !context.branchIds.includes(branchId)) throw new Error("The selected reporting branch is outside your access.");
  const ids = context.branches.filter(branch => !branchId || branch.id === branchId).map(branch => branch.id);
  if (!ids.length) return null;
  const range = resolveAnalyticsDateRange(request.range, analyticsToday(new Date()));
  const { data: service, error } = await context.admin.from("services")
    .select("id,name,service_date,present_count")
    .in("church_branch_id", ids).eq("status", "completed")
    .gte("service_date", range.from).lte("service_date", range.to)
    .order("present_count", { ascending: false, nullsFirst: false })
    .order("service_date", { ascending: false })
    .order("start_time", { ascending: false, nullsFirst: false })
    .order("id").limit(1).maybeSingle();
  if (error) throw new Error("Service attendance count is unavailable.");
  if (!service) return null;
  return { id: service.id, name: service.name, date: service.service_date, attendees: service.present_count };
}

/** Current assignments, limited to registrations through the inclusive Manila end date. */
export async function getDepartmentMemberCounts(request: AnalyticsRequest = {}): Promise<DepartmentMemberCount[]> {
  const context = await getAnalyticsContext();
  const selected = await getPortalBranchId();
  if (selected && request.branchId && selected !== request.branchId) throw new Error("The current branch has changed. Refresh and try again.");
  const branchId = selected ?? request.branchId;
  if (branchId && !context.branchIds.includes(branchId)) throw new Error("The selected reporting branch is outside your access.");
  const ids = context.branches.filter(branch => !branchId || branch.id === branchId).map(branch => branch.id);
  if (!ids.length) return [];
  const range = resolveAnalyticsDateRange(request.range, analyticsToday(new Date()));
  const end = `${range.to}T23:59:59.999999+08:00`;
  // Embedded counts retain departments with zero matching members. No member
  // identities or profiles cross the analytics boundary.
  const [departments, unassigned] = await Promise.all([
    allRows((from, to) => context.admin.from("departments")
      .select("id,name,is_active,members(count)")
      .in("members.church_branch_id", ids).eq("members.is_archived", false)
      .lte("members.created_at", end).order("name").order("id").range(from, to)),
    context.admin.from("members").select("id", { count: "exact", head: true })
      .in("church_branch_id", ids).eq("is_archived", false).is("department_id", null).lte("created_at", end),
  ]);
  if (unassigned.error || typeof unassigned.count !== "number" || !Number.isSafeInteger(unassigned.count) || unassigned.count < 0) throw new Error("Department member counts could not be loaded.");
  const rows = departments.map(department => {
    const count = department.members?.[0]?.count;
    if (typeof count !== "number" || !Number.isSafeInteger(count) || count < 0) throw new Error("Department member counts could not be loaded.");
    return { id: department.id, name: department.name, count, active: department.is_active };
  }).filter(row => row.active || row.count > 0).map(({ id, name, count }) => ({ id, name, count }));
  rows.sort((a, b) => b.count - a.count || a.name.localeCompare(b.name) || a.id.localeCompare(b.id));
  if (unassigned.count > 0) rows.push({ id: null, name: "Unassigned", count: unassigned.count });
  return rows;
}
