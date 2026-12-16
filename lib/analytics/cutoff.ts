import type { AnalyticsAggregates, AnalyticsDateRange, AnalyticsGrouping, InactivityTotals } from "./types";

export type CutoffMember = {
  id: string; church_branch_id: string; created_at: string;
  is_archived: boolean; member_status: string | null; first_attendance_date: string | null;
};

function localDate(timestamp: string): string {
  return new Date(Date.parse(timestamp) + 8 * 3600000).toISOString().slice(0, 10);
}
function period(date: string, grouping: AnalyticsGrouping): string {
  if (grouping === "day") return date;
  if (grouping === "month") return `${date.slice(0, 7)}-01`;
  const day = new Date(`${date}T00:00:00Z`);
  day.setUTCDate(day.getUTCDate() - (day.getUTCDay() + 6) % 7);
  return day.toISOString().slice(0, 10);
}

/** The reporting RPC's membership population is current/unbounded, so replace
 * ONLY its membership aggregates with the date-filtered, authorized population. */
export function cutoffMembership(members: CutoffMember[], branchIds: string[], range: AnalyticsDateRange, grouping: AnalyticsGrouping): Pick<AnalyticsAggregates, "membership" | "membershipTrend"> {
  const inRange = (date: string | null) => date !== null && date >= range.from && date <= range.to;
  const membership: AnalyticsAggregates["membership"] = [];
  const membershipTrend: AnalyticsAggregates["membershipTrend"] = [];
  for (const branchId of [null, ...branchIds]) {
    const rows = members.filter(member => branchId === null || member.church_branch_id === branchId);
    membership.push({ branchId,
      nonArchivedMembers: rows.filter(member => !member.is_archived).length,
      storedActiveMembers: rows.filter(member => !member.is_archived && member.member_status === "active").length,
      archivedMembers: rows.filter(member => member.is_archived).length,
      recordsAddedInRange: rows.filter(member => inRange(localDate(member.created_at))).length,
      firstAttendancesInRange: rows.filter(member => inRange(member.first_attendance_date)).length,
      missingFirstAttendanceDate: rows.filter(member => !member.is_archived && member.first_attendance_date === null).length,
    });
    const periods = new Map<string, { recordsAdded: number; firstAttendances: number }>();
    for (const member of rows) {
      for (const [date, kind] of [[localDate(member.created_at), "recordsAdded"], [member.first_attendance_date, "firstAttendances"]] as const) {
        if (!inRange(date)) continue;
        const start = period(date!, grouping), counts = periods.get(start) ?? { recordsAdded: 0, firstAttendances: 0 };
        counts[kind]++;
        periods.set(start, counts);
      }
    }
    membershipTrend.push(...[...periods].sort(([a], [b]) => a.localeCompare(b)).map(([periodStart, counts]) => ({ branchId, periodStart, ...counts })));
  }
  return { membership, membershipTrend };
}

/** Post-cutoff registrations have no eligible weeks as of the cutoff. The
 * monitoring RPC includes them with zero streak; remove exactly that known
 * contribution without changing any pre-cutoff member's calculated streak. */
export function cutoffMonitoring(totals: InactivityTotals[], excluded: Pick<CutoffMember, "church_branch_id" | "is_archived">[], thresholds: Map<string, number>): InactivityTotals[] {
  return totals.map(total => {
    const rows = excluded.filter(member => !member.is_archived && thresholds.has(member.church_branch_id) && (total.branchId === null || member.church_branch_id === total.branchId));
    const calculableMembers = total.calculableMembers - rows.length;
    if (calculableMembers < 0 || total.monitoringMembers < rows.length) throw new Error("Cutoff monitoring population changed. Refresh and try again.");
    return { ...total, monitoredMembers: total.monitoredMembers - rows.length, calculableMembers,
      monitoringMembers: total.monitoringMembers - rows.length,
      needsFollowUpPercent: calculableMembers ? total.needsFollowUpMembers / calculableMembers * 100 : null,
      averageConsecutiveAbsentWeeks: calculableMembers ? (total.averageConsecutiveAbsentWeeks ?? 0) * total.calculableMembers / calculableMembers : null,
      approachingFollowUpThreshold: total.approachingFollowUpThreshold - rows.filter(member => thresholds.get(member.church_branch_id) === 1).length,
    };
  });
}
