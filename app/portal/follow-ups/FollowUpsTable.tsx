"use client";
import { memberRecordsHref } from "@/lib/member-history-navigation";
import { useTableSort } from "@/components/ui/use-table-sort";
import { TableSortMenu } from "@/components/ui/table-sort-menu";
import { memberNameSortKey } from "@/lib/member-name";
import type { ReactNode } from "react";
import { BranchCard } from "@/components/ui/branch-card";
import { TableFilters } from "@/components/ui/table-filters";

import { PageBranchFilter, usePageBranchFilter } from "@/components/ui/page-branch-filter";
import { useListState } from "@/lib/use-list-state";
import { FeedbackMessage } from "@/components/ui/feedback-message";

import { SearchInput, TableToolbar } from "@/components/ui/table-toolbar";

import { Pagination } from "@/components/ui/pagination";


import { useId, useMemo, useState } from "react";
import { ScrollableTabs } from "@/components/ui/scrollable-tabs";
import { ExternalLink, History, Pencil } from "lucide-react";
import { FollowUpDetails, FollowUpDueBadge } from "./FollowUpDetails";
import { StatusBadge } from "@/components/ui/status-badge";
import { MemberAvatar } from "@/components/ui/member-avatar";
import { Button } from "@/components/ui/button";
import { ClearFiltersButton } from "@/components/ui/clear-filters-button";
import { FormField } from "@/components/ui/form-field";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { TableActionButton } from "@/components/ui/table-action-button";
import { TableColumnFilter } from "@/components/ui/table-column-filter";
import { formatAttendanceDate } from "@/lib/inactivity/presentation";
import { FollowUpOutcomeBadge } from "./FollowUpOutcomeBadge";
import { filterFollowUps, getDueStatus, FOLLOW_UP_METHODS, FOLLOW_UP_OUTCOMES, METHOD_LABELS, OUTCOME_LABELS,
  type DueFilter, type FollowUpBranch, type FollowUpListRow } from "./types";

const initialFilters = { search: "", branch: "", method: "", outcome: "", dateFrom: "", dateTo: "", due: "all" as DueFilter };
const firstPages = { due: 1, upcoming: 1, other: 1 };

export default function FollowUpsTable({ rows, branches, today, canUpdate, canCreate = false,
  actions,
}: {
  rows: FollowUpListRow[]; branches: FollowUpBranch[]; today: string; canUpdate: boolean; canCreate?: boolean;
} & { actions?: ReactNode }) {
  const [savedFilters, setFilters] = useListState("filters", initialFilters);
  const { branch, localBranch, setBranch, showBranch } = usePageBranchFilter(branches);
  const filters = useMemo(() => ({...savedFilters, branch: branch === "all" ? "" : branch}), [savedFilters,branch]);
  const [pages, setPages] = useListState("groupPages", firstPages);
  const [activeGroup, setActiveGroup] = useListState<keyof typeof firstPages>("followUpTab", "due");
  const tabId = useId();
  const [selectedRecord, setSelectedRecord] = useState<FollowUpListRow | null>(null);
  const resetPages = () => setPages(firstPages);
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
    setFilters(current => ({ ...current, dateFrom, dateTo })); resetPages(); setRangeError("");
  }
  function field(key: keyof typeof filters, value: string) { setFilters((current) => ({ ...current, [key]: value })); resetPages(); }
  const filtered = useMemo(() => filterFollowUps(rows, filters, today).filter(row =>
    !row.awaitingFirstContact || (!filters.method && !filters.outcome)), [rows, filters, today]);
  const grouped = { due: [], upcoming: [], other: [] } as Record<keyof typeof firstPages, FollowUpListRow[]>;
  for (const row of filtered) {
    const status = getDueStatus(row.nextFollowUpDate, today);
    grouped[row.followUpCase?.closedAt ? "other" : row.followUpCase && !row.nextFollowUpDate ? "due" : status === "upcoming" ? "upcoming" : status ? "due" : "other"].push(row);
  }
  const groups = [
    { key: "due", label: "Due and Overdue", empty: "No follow-ups are due or overdue." },
    { key: "upcoming", label: "Upcoming Follow-ups", empty: "No upcoming follow-ups." },
    { key: "other", label: "History", empty: "No follow-up history." },
  ] as const;
  const group = groups.find(item => item.key === activeGroup) ?? groups[0];
  const groupRows = grouped[group.key];
  const currentPage = Math.min(pages[group.key], Math.max(1, Math.ceil(groupRows.length / 10)));
  const hasClearableFilters = localBranch !== "all" || Boolean(filters.search.trim() || filters.method || filters.outcome || filters.due !== "all");
  function clearFilters() {
    setBranch("all");
    resetPages();
    setFilters((current) => ({ ...current, search: "", branch: "", method: "", outcome: "", due: "all" }));
  }
  const columnLabels = ["Member","Follow-up Date","Method","Outcome","Followed Up By","Next Follow-up","Actions"];
  const tableSort = useTableSort(columnLabels, resetPages);
  return (
    <section aria-label="Follow-up records" className="space-y-4">
      <BranchCard branches={branches} range={{from:filters.dateFrom,to:filters.dateTo,controls:(<form onSubmit={applyRange} aria-label="Follow-up date range" className="space-y-3">
          <div className="grid items-end gap-3 sm:grid-cols-2">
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
      </form>)}} />

      <TableToolbar actions={actions} className="items-center">
        <SearchInput id="follow-ups-search" aria-label="Search members" value={filters.search} onChange={(event) => field("search", event.target.value)} placeholder="Search members" />

      <TableFilters activeCount={Number(localBranch !== "all") + [Boolean(filters.method), Boolean(filters.outcome), filters.due !== "all"].filter(Boolean).length}><PageBranchFilter branches={branches} value={localBranch} onChange={value => { setBranch(value); resetPages(); }} /><TableColumnFilter label="Follow-up Method" value={filters.method || "all"} onChange={(value) => field("method", value === "all" ? "" : value)} options={[{ value: "all", label: "All methods" }, ...FOLLOW_UP_METHODS.map((method) => ({ value: method, label: METHOD_LABELS[method] }))]} />
<TableColumnFilter label="Follow-up Outcome" value={filters.outcome || "all"} onChange={(value) => field("outcome", value === "all" ? "" : value)} options={[{ value: "all", label: "All outcomes" }, ...FOLLOW_UP_OUTCOMES.map((outcome) => ({ value: outcome, label: OUTCOME_LABELS[outcome] }))]} />
<TableColumnFilter label="Next Follow-up" value={filters.due} onChange={value => {
  field("due", value);
  if (value !== "all") setActiveGroup(value === "upcoming" ? "upcoming" : "due");
}} options={[{ value: "all", label: "All dates" }, { value: "overdue", label: "Overdue" }, { value: "today", label: "Due Today" }, { value: "upcoming", label: "Upcoming" }]} />
</TableFilters>
<TableSortMenu sort={tableSort.sort} onChange={tableSort.onChange} columns={columnLabels.filter(label => label !== "Actions")} label="Sort follow-ups" />
{hasClearableFilters && <div><ClearFiltersButton onClick={clearFilters} /></div>}
</TableToolbar>
      <ScrollableTabs label="Follow-up groups" active={group.key}>
        <div role="tablist" aria-label="Follow-up groups" className="ui-tab-list flex w-max max-w-none">
          {groups.map((item, index) => <button key={item.key} type="button" role="tab" className="ui-tab-trigger"
            id={`${tabId}-${item.key}`} aria-controls={`${tabId}-panel`} aria-selected={group.key === item.key}
            tabIndex={group.key === item.key ? 0 : -1} onClick={() => setActiveGroup(item.key)}
            onKeyDown={event => {
              const next = event.key === "ArrowRight" ? (index + 1) % groups.length
                : event.key === "ArrowLeft" ? (index + groups.length - 1) % groups.length
                : event.key === "Home" ? 0 : event.key === "End" ? groups.length - 1 : null;
              if (next === null) return;
              event.preventDefault();
              setActiveGroup(groups[next].key);
              document.getElementById(`${tabId}-${groups[next].key}`)?.focus({ preventScroll: true });
            }}>
            {item.label} <span className="ml-1 tabular-nums text-slate-500">{grouped[item.key].length}</span>
          </button>)}
        </div>
      </ScrollableTabs>
      <section id={`${tabId}-panel`} role="tabpanel" aria-labelledby={`${tabId}-${group.key}`} tabIndex={0} className="space-y-3">
        <Table pagination={{page:currentPage,pageSize:10}} stickyColumn={0} mobileCards className="min-w-[920px]" aria-label={group.label} sort={tableSort.sort} onSortChange={tableSort.onChange} mobileLabels={columnLabels} mobileSortInToolbar>
          <TableHeader><TableRow>
            <TableHead>Member</TableHead><TableHead>Follow-up Date</TableHead>
            <TableHead>Method</TableHead>
            <TableHead>Outcome</TableHead>
            <TableHead>Followed Up By</TableHead>
            <TableHead>Next Follow-up</TableHead>
            <TableHead data-actions-column aria-label="Row actions" />
          </TableRow></TableHeader>
          <TableBody>{!groupRows.length ? (
            <TableRow><TableCell colSpan={7}><p className="py-3 text-center text-sm text-slate-500">{group.empty}</p></TableCell></TableRow>
          ) : groupRows.map((row) => {
            const due = getDueStatus(row.nextFollowUpDate, today);
            const historyHref = memberRecordsHref(row.memberId, "follow-ups", { returnTo: "/portal/follow-ups" });
            const openDetails = () => setSelectedRecord(row);
            const isDue = due === "today" || due === "overdue";
            const active = row.followUpCase && !row.followUpCase.closedAt;
            const firstContact = active && row.awaitingFirstContact;
            const badge = active && !row.nextFollowUpDate ? <StatusBadge variant="warning">{firstContact ? "Needs First Contact" : "Needs Contact"}</StatusBadge>
              : isDue ? <FollowUpDueBadge status={due} />
              : row.followUpCase?.closedAt ? <StatusBadge variant="muted">Closed</StatusBadge>
              : <FollowUpOutcomeBadge outcome={row.outcome} />;
            const attemptId = row.attempts?.[0]?.id ?? (!row.followUpCase ? row.id : undefined);
            const recordHref = active && canCreate && row.branchIsActive
              ? `/portal/follow-ups/new?${new URLSearchParams({ memberId: row.memberId, branchId: row.branchId, caseId: row.followUpCase!.id, returnTo: "/portal/follow-ups" })}` : undefined;
            return <TableRow key={row.id} mobile={{title:row.memberName,onTitleClick:openDetails,avatarName:row.memberName,subtitle:`${showBranch ? row.branchName + " · " : ""}${formatAttendanceDate(row.followUpDate)}`,meta:badge,omitFields:["Follow-up date"]}}>
              <TableCell data-sort-value={memberNameSortKey(row.memberName, row.memberLastName)} data-label="Member" className="min-w-48">
                <div className="flex items-center gap-3">
                  <MemberAvatar name={row.memberName} status={undefined} showStatus={false} />
                  <div className="min-w-0">
                    <button type="button" aria-haspopup="dialog" onClick={openDetails} className="inline-flex items-center gap-1.5 text-left font-medium text-[#203264] hover:text-[#365FA6] hover:underline">{row.memberName}<ExternalLink aria-hidden="true" className="size-3.5 shrink-0" /></button>
                    {showBranch && <p className="text-xs text-slate-500">{row.branchName}</p>}
                  </div>
                </div>
              </TableCell>
              <TableCell data-sort-value={row.followUpDate} data-label="Follow-up date" className="whitespace-nowrap">{row.awaitingFirstContact ? "—" : formatAttendanceDate(row.followUpDate)}</TableCell>
              <TableCell data-label="Method">{row.awaitingFirstContact ? "—" : METHOD_LABELS[row.method]}</TableCell>
              <TableCell data-label="Outcome">{row.awaitingFirstContact ? badge : <FollowUpOutcomeBadge outcome={row.outcome} />}</TableCell>
              <TableCell data-label="Followed up by">{row.performerName || "Not specified / account removed"}</TableCell>
              <TableCell data-sort-value={row.nextFollowUpDate ?? ""} data-label="Next follow-up" className="whitespace-nowrap">{active && !row.nextFollowUpDate ? badge : formatAttendanceDate(row.nextFollowUpDate)}{isDue && <div className="mt-1"><FollowUpDueBadge status={due} /></div>}</TableCell>
              <TableCell data-label="Actions"><div className="flex flex-wrap gap-3">
                {recordHref && <TableActionButton preserveContext href={recordHref} icon={<Pencil />}>Record follow-up</TableActionButton>}
                <TableActionButton preserveContext href={historyHref} icon={<History />}>View history</TableActionButton>
                {canUpdate && row.branchIsActive && attemptId && <TableActionButton preserveContext href={`/portal/follow-ups/${attemptId}/edit`} icon={<Pencil />}>Edit contact</TableActionButton>}
              </div></TableCell>
            </TableRow>;
          })}</TableBody>
        </Table>
        <Pagination label={group.label + " pagination"} page={currentPage} pageSize={10} total={groupRows.length} noun="records"
          onPageChange={next => setPages(current => ({ ...current, [group.key]: next }))} />
      </section>
      {selectedRecord && <FollowUpDetails record={selectedRecord} today={today} canReopen={canUpdate} onClose={() => setSelectedRecord(null)} />}
    </section>
  );
}
