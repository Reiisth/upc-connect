"use client";
import { memberRecordsHref } from "@/lib/member-history-navigation";
import Link from "@/components/ui/intent-link";
import { ListMetricCard } from "@/components/ui/list-metric-card";
import type { TableSort } from "@/lib/table-values";
import { useTableSort } from "@/components/ui/use-table-sort";
import { TableSortMenu } from "@/components/ui/table-sort-menu";
import { memberNameSortKey } from "@/lib/member-name";
import { TableFilters } from "@/components/ui/table-filters";
import { PageBranchFilter, usePageBranchFilter } from "@/components/ui/page-branch-filter";

import { useListState } from "@/lib/use-list-state";
import { SearchInput, TableToolbar } from "@/components/ui/table-toolbar";

import { MemberAvatar } from "@/components/ui/member-avatar";



import { Pagination } from "@/components/ui/pagination";


import { useEffect, useMemo, useRef } from "react";
import { CalendarDays, CircleAlert, CircleCheck, CircleHelp, UsersRound, ClipboardPen, ExternalLink, History, UserRoundCog } from "lucide-react";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { FormField } from "@/components/ui/form-field";
import { Input } from "@/components/ui/input";
import { usePortalBranch } from "@/components/portal-branch-context";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { TableActionButton } from "@/components/ui/table-action-button";
import { getMonitoringCounts, filterInactivityRows, formatAttendanceDate, formatRecentRate, getAttendanceFlag, type InactivityMemberRow } from "@/lib/inactivity/presentation";

export default function InactivityTable({ rows, canCreateFollowUps = false, canViewFollowUps = false, canViewAttendance = false, canViewMemberStatus = false, canUpdateMemberStatus = false, showSummary = true, hideControls = false, resetKey = "", sharedSort, group, statePrefix = "", label = "Member inactivity results" }: {
  sharedSort?: { sort: TableSort | null; onChange: (sort: TableSort | null) => void }; hideControls?: boolean; resetKey?: string; group?: "follow-up" | "regular"; showSummary?: boolean; statePrefix?: string; label?: string; rows: InactivityMemberRow[]; canCreateFollowUps?: boolean; canViewFollowUps?: boolean; canViewAttendance?: boolean; canViewMemberStatus?: boolean; canUpdateMemberStatus?: boolean;
}) {
  const { branchId, branches } = usePortalBranch();
  const showBranch = (branchId ?? "all") === "all";
  const [page, setPage] = useListState(statePrefix + "page", 1);
  const [search, setSearch] = useListState(statePrefix + "search", "");
  const [minimum, setMinimum] = useListState(statePrefix + "minimum", "");
  const { localBranch, setBranch } = usePageBranchFilter(branches, statePrefix + "branchFilter");
  const filtered = useMemo(() => filterInactivityRows(hideControls || localBranch === "all" ? rows : rows.filter(row => row.branchId === localBranch), {
    search: hideControls ? "" : search, status: "all", minimumAbsences: hideControls ? 0 : Number(minimum) || 0,
  }), [rows, search, minimum, hideControls, localBranch]);
  const totalPages = Math.max(1, Math.ceil(filtered.length / 10));
  const currentPage = Math.min(page, totalPages);
  const pageRows = filtered;
  const hasRowActions = (canCreateFollowUps && group !== "regular") || canViewFollowUps || canViewAttendance || canUpdateMemberStatus;
  const hasFilters = Boolean(search || minimum || localBranch !== "all");

  const previousResetKey = useRef(resetKey);
  useEffect(() => {
    if (previousResetKey.current !== resetKey) {
      previousResetKey.current = resetKey;
      setPage(1);
    }
  }, [resetKey, setPage]);

  const columnLabels = ["Member","Absent Weeks","Last Attendance","Recent Rate","Actions"];
  const localSort = useTableSort(columnLabels, () => setPage(1), statePrefix + "columnSort");
  const tableSort = sharedSort ?? localSort;
  return (
    <section aria-label={label} className="space-y-4">
      {showSummary && <InactivityMetrics rows={filtered} />}

      {!hideControls && <TableToolbar className="items-end">
        <FormField label="Search members" htmlFor={statePrefix + "inactivity-search"} className="min-w-0 flex-1 sm:w-72 sm:flex-none">
          <SearchInput id={statePrefix + "inactivity-search"} placeholder="Search by member name"
              value={search} onChange={(event) => { setSearch(event.target.value); setPage(1); }} />
        </FormField>


      <TableFilters activeCount={Number(Boolean(minimum)) + Number(localBranch !== "all")}><PageBranchFilter value={localBranch} onChange={value => { setBranch(value); setPage(1); }} /><FormField label="Minimum absent weeks" htmlFor={statePrefix + "inactivity-minimum"}>
          <Input id={statePrefix + "inactivity-minimum"} type="number" min={0} step={1} placeholder="Any"
            value={minimum} onChange={(event) => { setMinimum(event.target.value); setPage(1); }} />
        </FormField></TableFilters>
<TableSortMenu sort={tableSort.sort} onChange={tableSort.onChange} columns={columnLabels.filter(label => label !== "Actions")} label="Sort inactivity" />
{hasFilters && <Button type="button" variant="ghost" size="sm" onClick={() => {
          setSearch(""); setMinimum(""); setBranch("all"); setPage(1);
        }}>Clear filters</Button>}
</TableToolbar>}



      {filtered.length === 0 ? (
        <EmptyState title={rows.length ? "No matching members" : group === "follow-up" ? "No members need follow-up" : group === "regular" ? "No regular members to display" : "No members to monitor"}
          description={rows.length ? "Try another name or adjust the filters." : group ? "No members in this group for the selected branch." : "This branch has no non-archived member records."} />
      ) : (
        <>
          <Table  pagination={{page:currentPage,pageSize:10}}  mobileCards className="min-w-[700px]" aria-label={label + " table"} sort={tableSort.sort} onSortChange={tableSort.onChange} mobileLabels={columnLabels} mobileSortInToolbar={!hideControls || Boolean(sharedSort)}>
            <TableHeader>
              <TableRow>
                <TableHead>Member</TableHead>
                <TableHead>Absent Weeks</TableHead>
                <TableHead>Last Attendance</TableHead>
                <TableHead>Recent Rate</TableHead>
                {hasRowActions && <TableHead data-actions-column aria-label="Row actions" />}
              </TableRow>
            </TableHeader>
            <TableBody>
              {pageRows.map((row) => {
                const derivedStatus = getAttendanceFlag(row);
                const followUpHref = canCreateFollowUps
                  ? `/portal/follow-ups/new?${new URLSearchParams({ memberId: row.memberId, branchId: row.branchId, returnTo: "/portal/inactivity" })}`
                  : undefined;
                const branchName = row.branchName ?? branches.find(branch => branch.id === row.branchId)?.name ?? "Unknown branch";
                return (
                  <TableRow key={row.memberId} mobile={{title:row.memberName,titleHref:followUpHref,avatarName:row.memberName,memberStatus:canViewMemberStatus ? row.memberStatus : undefined,omitFields:["Absent weeks","Last attendance"],metaClassName:"self-start",meta:<><span className="block text-[10px] text-slate-500">Absent weeks</span><span className="block text-lg font-semibold leading-tight text-[#203264]">{row.consecutiveAbsentWeeks === null ? "Unknown" : `${row.consecutiveAbsentWeeks} / ${row.inactivityThresholdWeeks}`}</span></>,subtitle:<><p>{row.lastAttendedDate ? `Last attended on ${formatAttendanceDate(row.lastAttendedDate)}` : "No recorded attendance"}</p>{showBranch && <p>{branchName}</p>}</>,details:derivedStatus === "unknown" ? <p className="text-xs text-slate-500">Missing or invalid UPC Connect registration date</p> : row.calculationStatus === "evaluated" && row.recentEligibleWeeks === 0 ? <p className="text-xs text-slate-500">No eligible completed weeks yet</p> : null}}>
                    <TableCell data-sort-value={memberNameSortKey(row.memberName, row.memberLastName)} data-label="Member" className="text-left">
                      <div className="flex items-center gap-3">
                        <MemberAvatar name={row.memberName} status={canViewMemberStatus ? row.memberStatus : undefined} showStatus={canViewMemberStatus} />
                        <div className="min-w-0">
                        {followUpHref ? <Link preserveContext href={followUpHref} className="inline-flex items-center gap-1.5 font-medium text-[#203264] hover:text-[#365FA6] hover:underline">
                          {row.memberName}<ExternalLink aria-hidden="true" className="size-3.5 shrink-0" />
                        </Link> : <p className="font-medium text-[#203264]">{row.memberName}</p>}
                      {showBranch && <p className="mt-1 text-xs text-slate-500">{branchName}</p>}
                      {derivedStatus === "unknown" && (
                        <p className="mt-1 text-xs text-slate-500">Missing or invalid UPC Connect registration date</p>
                      )}
                      {row.calculationStatus === "evaluated" && row.recentEligibleWeeks === 0 && (
                        <p className="mt-1 text-xs text-slate-500">No eligible completed weeks yet</p>
                      )}
                        </div>
                      </div>
                    </TableCell>
                    <TableCell data-label="Absent weeks" className="whitespace-nowrap tabular-nums">
                      {row.consecutiveAbsentWeeks === null ? "—" : `${row.consecutiveAbsentWeeks} / ${row.inactivityThresholdWeeks} weeks`}
                    </TableCell>
                    <TableCell data-label="Last attendance" className="whitespace-nowrap">{formatAttendanceDate(row.lastAttendedDate)}</TableCell>
                    <TableCell data-label="Recent rate" className="whitespace-nowrap tabular-nums">{formatRecentRate(row)}</TableCell>
                    {hasRowActions && <TableCell data-label="Actions">
                      <div className="flex min-w-44 max-w-sm flex-wrap items-center gap-x-3 gap-y-0 sm:[&_a]:min-h-8">
                        {followUpHref && derivedStatus === "needs_follow_up" && <TableActionButton preserveContext href={followUpHref}
                          icon={<ClipboardPen />} className="text-[#203264]">Record follow-up</TableActionButton>}
                        {canViewFollowUps && (row.activeFollowUpCaseId
                          ? <TableActionButton preserveContext href={`/portal/follow-ups?case=${encodeURIComponent(row.activeFollowUpCaseId)}`} icon={<ClipboardPen />}>View active case</TableActionButton>
                          : <TableActionButton preserveContext href={memberRecordsHref(row.memberId, "follow-ups", { returnTo: "/portal/inactivity" })} icon={<History />}>View follow-ups</TableActionButton>)}
                        {canViewAttendance && <TableActionButton preserveContext href={memberRecordsHref(row.memberId, "attendance", { returnTo: "/portal/inactivity" })} icon={<CalendarDays />}>View attendance records</TableActionButton>}
                        {canUpdateMemberStatus && <TableActionButton preserveContext href={`/portal/members/${row.memberId}/edit`} icon={<UserRoundCog />}>Review member status</TableActionButton>}
                      </div>
                    </TableCell>}
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
          <Pagination label={label + " pagination"} page={currentPage} pageSize={10} total={filtered.length} noun="members" onPageChange={setPage} />
        </>
      )}

    </section>
  );
}

export function InactivityMetrics({ rows }: { rows: InactivityMemberRow[] }) {
  const counts = getMonitoringCounts(rows);
  return <div className="grid grid-cols-2 gap-3 xl:grid-cols-4" aria-label="Selected branch monitoring totals">
    {[
      { label: "Total Monitored", value: counts.total, icon: UsersRound },
      { label: "Monitoring", value: counts.monitoring, icon: CircleCheck },
      { label: "Needs Follow-up", value: counts.needsFollowUp, icon: CircleAlert },
      { label: "Unknown", value: counts.unknown, icon: CircleHelp },
    ].map(({ label, value, icon: Icon }, index) => (
      <ListMetricCard key={label} label={label} value={value} icon={<Icon />} featured={index === 0} />
    ))}
  </div>;
}
