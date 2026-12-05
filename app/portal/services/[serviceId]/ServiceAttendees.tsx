import { ClipboardCheck, SearchX } from "lucide-react";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import Link from "@/components/ui/intent-link";
import { Pagination } from "@/components/ui/pagination";
import { Table, TableBody, TableCell, TableHeader, TableRow } from "@/components/ui/table";
import { formatManilaTimestamp } from "@/lib/manila-time";
import type { createAdminClient } from "@/lib/supabase/admin";
import { ServiceRecordsSearch } from "./ServiceRecordsLayout";

type Attendee = {
  id: string;
  check_in_time: string | null;
  member: { first_name: string | null; middle_name: string | null; last_name: string | null } | null;
};
const pageSize = 10;

export async function loadServiceAttendees(admin: ReturnType<typeof createAdminClient>, serviceId: string, search: string, page: number) {
  const terms = search.match(/[\p{L}\p{M}\p{N}'’-]+/gu)?.slice(0, 8) ?? [];
  const readPage = (current: number) => {
    let query = admin.from("attendance_records")
      .select("id,check_in_time,member:members!inner(first_name,middle_name,last_name)", { count: "exact" })
      .eq("service_id", serviceId).eq("attendance_status", "present")
      .order("member(last_name)").order("member(first_name)").order("id");
    for (const term of terms) {
      query = query.or(`first_name.ilike.*${term}*,middle_name.ilike.*${term}*,last_name.ilike.*${term}*`, { referencedTable: "member" });
    }
    return query.range((current - 1) * pageSize, current * pageSize - 1)
      .overrideTypes<Attendee[], { merge: false }>();
  };
  if (search && !terms.length) return { records: [], page: 1, total: 0 };
  const requested = Number.isSafeInteger(page) && page > 0 && page <= 100_000 ? page : 1;
  let result = await readPage(requested);
  const current = Math.min(requested, Math.max(1, Math.ceil((result.count ?? 0) / pageSize)));
  if (current !== requested) result = await readPage(current);
  if (result.error) throw new Error("Unable to load attendance for this service.");
  return { records: result.data ?? [], page: current, total: result.count ?? 0 };
}

export function ServiceAttendees({ attendees, search, detailPath, serviceId, returnTo, canRecord, clearHref, hrefForPage }: {
  attendees: Awaited<ReturnType<typeof loadServiceAttendees>>;
  search: string;
  detailPath: string;
  serviceId: string;
  returnTo?: string;
  canRecord: boolean;
  clearHref: string;
  hrefForPage: (page: number) => string;
}) {
  return <div className="space-y-3">
    <ServiceRecordsSearch tab="attendance" search={search} detailPath={detailPath} returnTo={returnTo}
      clearHref={clearHref} label="Search present attendees" placeholder="Search attendees..."
      actions={canRecord ? <Button size="sm" asChild>
      <Link preserveContext href={`/portal/services/${serviceId}/attendance`}><ClipboardCheck aria-hidden="true" />
        Manage Attendance
      </Link>
    </Button> : undefined} />
    {!attendees.records.length ? <EmptyState icon={<SearchX className="size-5" />}
      title={search ? "No matching attendees" : "No present attendees recorded"} /> : <>
      <Table aria-label="Present attendees" className="min-w-[350px] [&_td]:py-2">
        <TableHeader><TableRow>
          <th scope="col" className="sticky left-0 z-10 bg-slate-50 px-4 py-2 text-left text-xs font-semibold uppercase tracking-wide text-slate-500">Member</th>
          <th scope="col" className="bg-slate-50 px-4 py-2 text-left text-xs font-semibold uppercase tracking-wide text-slate-500">Check-in time</th>
        </TableRow></TableHeader>
        <TableBody>{attendees.records.map(record => <TableRow key={record.id}>
          <TableCell>{[record.member?.first_name, record.member?.middle_name, record.member?.last_name].filter(Boolean).join(" ") || "Unknown member"}</TableCell>
          <TableCell className="whitespace-nowrap tabular-nums">{record.check_in_time ? formatManilaTimestamp(record.check_in_time) : "—"}</TableCell>
        </TableRow>)}</TableBody>
      </Table>
      <Pagination page={attendees.page} pageSize={pageSize} total={attendees.total} label="Present attendees pages" noun="attendees" hrefForPage={hrefForPage} />
    </>}
  </div>;
}
