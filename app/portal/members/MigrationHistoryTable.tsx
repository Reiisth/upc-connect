import { ExternalLink } from "lucide-react";
import { memberRecordsHref } from "@/lib/member-history-navigation";
import { standardCardPadding } from "@/components/ui/card";
import { memberNameSortKey } from "@/lib/member-name";
import Link from "@/components/ui/intent-link";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { StatusBadge } from "@/components/ui/status-badge";
import { formatManilaTimestamp } from "@/lib/manila-time";
import type { MigrationEvent } from "@/lib/member-migrations/server";

export function MigrationHistoryTable({ rows, showMember = false, sort = "" }: { rows: MigrationEvent[]; showMember?: boolean; sort?: string }) {
  return <Table mobileSortInToolbar={showMember} className={showMember ? "min-w-[700px]" : undefined} mobileLabels={showMember ? ["Recorded Date","Member","Movement","From","To"] : ["Recorded Date","Movement","From","To"]} mobileCards stickyColumn={showMember?1:0} serverSort={{keys:showMember?["date","member","kind","from","to"]:["date","kind","from","to"],value:sort}}><TableHeader><TableRow><TableHead>Recorded Date</TableHead>{showMember && <TableHead>Member</TableHead>}<TableHead>Movement</TableHead><TableHead>From</TableHead><TableHead>To</TableHead></TableRow></TableHeader>
    <TableBody>{rows.length ? rows.map(row => <TableRow key={row.id} mobile={{title:row.member_name,href:showMember ? memberRecordsHref(row.member_id, "migrations") : undefined,linkLabel:"View History",avatarName:row.member_name,paddingClassName:showMember ? undefined : standardCardPadding,subtitle:formatManilaTimestamp(row.recorded_at),meta:<StatusBadge variant={row.kind === "departure" ? "warning" : row.kind === "return" ? "success" : "info"}>{row.kind === "departure" ? "Departure" : row.kind === "return" ? "Return" : "Transfer"}</StatusBadge>}}>
      <TableCell data-label="Recorded date" className="whitespace-nowrap">{formatManilaTimestamp(row.recorded_at)}</TableCell>
      {showMember && <TableCell data-sort-value={memberNameSortKey(row.member_name)} data-label="Member"><Link preserveContext className="inline-flex items-center gap-1.5 font-medium text-[#203264] hover:text-[#365FA6] hover:underline" href={memberRecordsHref(row.member_id, "migrations")}>{row.member_name}<ExternalLink className="size-3.5 shrink-0" aria-hidden="true" /></Link></TableCell>}
      <TableCell data-label="Movement"><StatusBadge variant={row.kind === "departure" ? "warning" : row.kind === "return" ? "success" : "info"}>{row.kind === "departure" ? "Departure" : row.kind === "return" ? "Return" : "Transfer"}</StatusBadge></TableCell>
      <TableCell data-label="From">{row.from_branch_name ?? "Outside the church"}</TableCell><TableCell data-label="To">{row.to_branch_name ?? "Outside the church"}</TableCell>
    </TableRow>) : <TableRow><TableCell colSpan={showMember ? 5 : 4}><p role="status" className="py-3 text-center text-slate-500">No recorded movements match this selection.</p></TableCell></TableRow>}</TableBody>
  </Table>;
}
