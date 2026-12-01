"use client";
import { memberRecordsHref } from "@/lib/member-history-navigation";
import { useTableSort } from "@/components/ui/use-table-sort";
import { TableSortMenu } from "@/components/ui/table-sort-menu";
import { memberNameSortKey } from "@/lib/member-name";
import type { ReactNode } from "react";
import { BranchCard } from "@/components/ui/branch-card";
import { TableFilters } from "@/components/ui/table-filters";

import { usePortalBranch } from "@/components/portal-branch-context";
import { useListState } from "@/lib/use-list-state";
import { FeedbackMessage } from "@/components/ui/feedback-message";

import { SearchInput, TableToolbar } from "@/components/ui/table-toolbar";

import { Pagination } from "@/components/ui/pagination";


import { useMemo, useState } from "react";
import { History, Pencil } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ClearFiltersButton } from "@/components/ui/clear-filters-button";
import { EmptyState } from "@/components/ui/empty-state";
import { FormField } from "@/components/ui/form-field";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { TableActionButton } from "@/components/ui/table-action-button";
import { TableColumnFilter } from "@/components/ui/table-column-filter";
import { formatAttendanceDate } from "@/lib/inactivity/presentation";
import { FollowUpOutcomeBadge } from "./FollowUpOutcomeBadge";
import { filterFollowUps, getDueStatus, FOLLOW_UP_METHODS, FOLLOW_UP_OUTCOMES, METHOD_LABELS, OUTCOME_LABELS,
  type DueFilter, type FollowUpBranch, type FollowUpRecord } from "./types";

const initialFilters = { search: "", branch: "", method: "", outcome: "", dateFrom: "", dateTo: "", due: "all" as DueFilter };

export default function FollowUpsTable({ rows, today, canUpdate ,
  actions,
  introduction,
}: {
  rows: FollowUpRecord[]; branches: FollowUpBranch[]; today: string; canUpdate: boolean;
} & { actions?: ReactNode; introduction?: ReactNode }) {
  const [savedFilters, setFilters] = useListState("filters", initialFilters);
  const branchId = usePortalBranch().branchId;
  const filters = useMemo(() => ({...savedFilters, branch: branchId ?? ""}), [savedFilters,branchId]);
  const [page, setPage] = useListState("page", 1);
  const [period, setPeriod] = useListState("period", "all");
  const [dateFrom, setDateFrom] = useListState("dateFrom", "");
  const [dateTo, setDateTo] = useListState("dateTo", "");
  const [rangeError, setRangeError] = useState("");
  function choosePeriod(value: string) {
    setPeriod(value); setRangeError("");
    if (value === "custom") return;
    setDateTo(value === "all" ? "" : today);
    setDateFrom(value === "all" ? "" : value === "month" ? `${today.slice(0, 7)}-01` : value === "year" ? `${today.slice(0, 4)}-01-01` : new Date(Date.parse(`${today}T00:00:00Z`) - 29 * 86400000).toISOString().slice(0, 10));
  }
  function applyRange(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (dateFrom && dateTo && dateFrom > dateTo) { setRangeError("The end date must be on or after the start date."); return; }
    setFilters(current => ({ ...current, dateFrom, dateTo })); setPage(1); setRangeError("");
  }
  function field(key: keyof typeof filters, value: string) { setFilters((current) => ({ ...current, [key]: value })); setPage(1); }
  const filtered = useMemo(() => filterFollowUps(rows, filters, today), [rows, filters, today]);
  const totalPages = Math.max(1, Math.ceil(filtered.length / 10));
  const currentPage = Math.min(page, totalPages);
  const pageRows = filtered;
  const hasClearableFilters = Boolean(filters.search.trim() || filters.method || filters.outcome || filters.due !== "all");
  function clearFilters() {
    setPage(1);
    setFilters((current) => ({ ...current, search: "", branch: "", method: "", outcome: "", due: "all" }));
  }
  const columnLabels = ["Follow-up Date","Member","Method","Outcome","Followed Up By","Next Follow-up","Actions"];
  const tableSort = useTableSort(columnLabels, () => setPage(1));
  return (
    <section aria-label="Follow-up records" className="space-y-4">
      <BranchCard range={{...{from:filters.dateFrom,to:filters.dateTo},controls:(<form onSubmit={applyRange} aria-label="Follow-up date range">
        <fieldset aria-labelledby="follow-ups-range-title" className="rounded-xl border border-slate-200 bg-white p-3 sm:p-4">
          <h2 id="follow-ups-range-title" className="mb-3 text-sm font-semibold text-[#203264]">Follow-up date range</h2>
          <div className="grid grid-cols-1 items-end gap-3 sm:grid-cols-2 sm:grid-cols-2">
            <FormField label="Period" htmlFor="follow-ups-period" className="col-span-1 sm:col-span-2 lg:col-span-1">
              <Select id="follow-ups-period" value={period} onChange={e => choosePeriod(e.target.value)}>
                <option value="all">All time</option><option value="month">This month</option><option value="last30">Last 30 days</option><option value="year">Year to date</option><option value="custom">Custom range</option>
              </Select>
            </FormField>
            <FormField label="From" htmlFor="follow-ups-from"><Input id="follow-ups-from" type="date" value={dateFrom} max={dateTo || undefined} onChange={e => { setDateFrom(e.target.value); setPeriod("custom"); }} aria-invalid={Boolean(rangeError)} /></FormField>
            <FormField label="To" htmlFor="follow-ups-to"><Input id="follow-ups-to" type="date" value={dateTo} min={dateFrom || undefined} onChange={e => { setDateTo(e.target.value); setPeriod("custom"); }} aria-invalid={Boolean(rangeError)} /></FormField>
            <Button type="submit" className="col-span-1 sm:col-span-2 lg:col-span-1">Apply range</Button>
          </div>
          {rangeError && <FeedbackMessage className="mt-2">{rangeError}</FeedbackMessage>}
        </fieldset>
      </form>)}} />
      {introduction}

      <TableToolbar actions={actions} className="items-end">
        <FormField label="Search members" htmlFor="follow-ups-search" className="min-w-0 flex-1 sm:w-72 sm:flex-none"><SearchInput id="follow-ups-search" value={filters.search} onChange={(event) => field("search", event.target.value)} placeholder="Member name" /></FormField>

      <TableFilters activeCount={[Boolean(filters.method), Boolean(filters.outcome), filters.due !== "all"].filter(Boolean).length}><TableColumnFilter label="Follow-up Method" value={filters.method || "all"} onChange={(value) => field("method", value === "all" ? "" : value)} options={[{ value: "all", label: "All methods" }, ...FOLLOW_UP_METHODS.map((method) => ({ value: method, label: METHOD_LABELS[method] }))]} />
<TableColumnFilter label="Follow-up Outcome" value={filters.outcome || "all"} onChange={(value) => field("outcome", value === "all" ? "" : value)} options={[{ value: "all", label: "All outcomes" }, ...FOLLOW_UP_OUTCOMES.map((outcome) => ({ value: outcome, label: OUTCOME_LABELS[outcome] }))]} />
<TableColumnFilter label="Next Follow-up" value={filters.due} onChange={(value) => field("due", value)} options={[{ value: "all", label: "All dates" }, { value: "overdue", label: "Overdue" }, { value: "today", label: "Due Today" }, { value: "upcoming", label: "Upcoming" }]} />
</TableFilters>
<TableSortMenu sort={tableSort.sort} onChange={tableSort.onChange} columns={columnLabels.filter(label => label !== "Actions")} label="Sort follow-ups" />
{hasClearableFilters && <div><ClearFiltersButton onClick={clearFilters} /></div>}
</TableToolbar>
      {!rows.length ? <EmptyState title="No follow-ups recorded" description="A record appears only when staff records a follow-up action." /> : (
        <Table  pagination={{page:currentPage,pageSize:10}}  stickyColumn={1} mobileCards className="min-w-[1080px]" aria-label="Historical member follow-ups" sort={tableSort.sort} onSortChange={tableSort.onChange} mobileLabels={columnLabels} mobileSortInToolbar>
          <TableHeader><TableRow>
            <TableHead>Follow-up Date</TableHead><TableHead>Member</TableHead>
            <TableHead>Method</TableHead>
            <TableHead>Outcome</TableHead>
            <TableHead>Followed Up By</TableHead>
            <TableHead>Next Follow-up</TableHead>
            <TableHead data-actions-column aria-label="Row actions" />
          </TableRow></TableHeader>
          <TableBody>{!filtered.length ? (
            <TableRow><TableCell colSpan={7}><p role="status" className="py-3 text-center text-sm text-slate-500">No follow-ups match the current filters.</p></TableCell></TableRow>
          ) : pageRows.map((row) => {
            const due = getDueStatus(row.nextFollowUpDate, today);
            return <TableRow key={row.id} mobile={{title:row.memberName,avatarName:row.memberName,subtitle:`${row.branchName} | ${formatAttendanceDate(row.followUpDate)}`,href:memberRecordsHref(row.memberId, "follow-ups"),linkLabel:"View History"}}>
              <TableCell data-sort-value={row.followUpDate} data-label="Follow-up date" className="whitespace-nowrap">{formatAttendanceDate(row.followUpDate)}</TableCell>
              <TableCell data-sort-value={memberNameSortKey(row.memberName, row.memberLastName)} data-label="Member" className="min-w-40"><p className="font-medium">{row.memberName}</p><p className="mt-1 text-xs text-slate-500">{row.branchName}</p></TableCell><TableCell data-label="Method">{METHOD_LABELS[row.method]}</TableCell>
              <TableCell data-label="Outcome"><FollowUpOutcomeBadge outcome={row.outcome} /></TableCell>
              <TableCell data-label="Followed up by">{row.performerName || "Not specified / account removed"}</TableCell>
              <TableCell data-sort-value={row.nextFollowUpDate ?? ""} data-label="Next follow-up" className="whitespace-nowrap">{formatAttendanceDate(row.nextFollowUpDate)}{due && <p className="mt-1 text-xs text-slate-500">{due === "today" ? "Due Today" : due === "overdue" ? "Overdue" : "Upcoming"}</p>}</TableCell>
              <TableCell data-label="Actions"><div className="flex flex-wrap gap-3">
                <TableActionButton preserveContext href={memberRecordsHref(row.memberId, "follow-ups")} icon={<History />}>History</TableActionButton>
                {canUpdate && row.branchIsActive && <TableActionButton preserveContext href={`/portal/follow-ups/${row.id}/edit`} icon={<Pencil />}>Edit</TableActionButton>}
              </div></TableCell>
            </TableRow>;
          })}</TableBody>
        </Table>
      )}
      {filtered.length > 0 && <Pagination label="Follow-ups pagination" page={currentPage} pageSize={10} total={filtered.length} noun="records" onPageChange={setPage} />}
    </section>
  );
}
