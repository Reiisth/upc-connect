import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";
import { readAllPages } from "@/lib/supabase/read-all-pages";

/** Only call with member IDs selected through authorized HOME-branch scope. */
export async function loadMonitoringParticipation(
  admin: ReturnType<typeof createAdminClient>, memberIds: string[], from: string, to: string,
) {
  type Row = {
    id: string; member_id: string; service_id: string; attendance_status: string;
    services: { church_branch_id: string; status: string; service_date: string };
  };
  const rows: Row[] = [];
  // Bound both dimensions: four authorized member groups, four pages each.
  // Keep the conservative 500-row page size so API row caps cannot lose history.
  for (let offset = 0; offset < memberIds.length; offset += 400) {
    const groups = Array.from({ length: Math.min(4, Math.ceil((memberIds.length - offset) / 100)) }, (_, index) =>
      memberIds.slice(offset + index * 100, offset + (index + 1) * 100));
    const pages = await Promise.all(groups.map(ids => readAllPages((start, end) => admin.from("attendance_records")
      .select("id, member_id, service_id, attendance_status, services!inner(church_branch_id, status, service_date)")
      .in("member_id", ids)
      .eq("services.status", "completed").gte("services.service_date", from).lte("services.service_date", to)
      .in("attendance_status", ["present", "excused"]).order("id").range(start, end), 4)));
    for (const page of pages) rows.push(...page as unknown as Row[]);
  }
  return rows;
}
