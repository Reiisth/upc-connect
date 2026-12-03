"use client";

import { ChevronDown } from "lucide-react";
import { useMemo, type ComponentProps } from "react";
import { ClearFiltersButton } from "@/components/ui/clear-filters-button";
import { FormField } from "@/components/ui/form-field";
import { Input } from "@/components/ui/input";
import { TableSortMenu } from "@/components/ui/table-sort-menu";
import { useTableSort } from "@/components/ui/use-table-sort";
import { TableFilters } from "@/components/ui/table-filters";
import { PageBranchFilter, usePageBranchFilter } from "@/components/ui/page-branch-filter";
import { SearchInput, TableToolbar } from "@/components/ui/table-toolbar";
import { filterInactivityRows, getAttendanceFlag } from "@/lib/inactivity/presentation";
import { useListState } from "@/lib/use-list-state";
import InactivityTable, { InactivityMetrics } from "./InactivityTable";

type Props = Pick<ComponentProps<typeof InactivityTable>, "rows" | "canCreateFollowUps" | "canViewFollowUps" | "canViewAttendance" | "canViewMemberStatus" | "canUpdateMemberStatus">;

export default function InactivityMonitoring({ rows, ...permissions }: Props) {
  const [search, setSearch] = useListState("search", "");
  const [minimum, setMinimum] = useListState("minimum", "");
  const { branch, localBranch, setBranch } = usePageBranchFilter();
  const filtered = useMemo(() => filterInactivityRows(branch === "all" ? rows : rows.filter(row => row.branchId === branch), {
    search, status: "all", minimumAbsences: Number(minimum) || 0,
  }), [rows, search, minimum, branch]);
  const needsFollowUp = filtered.filter(row => getAttendanceFlag(row) === "needs_follow_up");
  const regularMembers = filtered.filter(row => getAttendanceFlag(row) !== "needs_follow_up");
  const sortColumns = ["Member", "Absent Weeks", "Last Attendance", "Recent Rate"];
  const tableSort = useTableSort(sortColumns);
  const resetKey = JSON.stringify([search, minimum, branch, tableSort.sort]);

  return <div className="space-y-4">
    <InactivityMetrics rows={filtered} />
    <TableToolbar>
      <SearchInput id="inactivity-search" aria-label="Search members" placeholder="Search by member name" value={search} onChange={event => setSearch(event.target.value)} />
      <TableFilters activeCount={Number(Boolean(minimum)) + Number(localBranch !== "all")}>
        <PageBranchFilter value={localBranch} onChange={setBranch} />
        <FormField label="Minimum absent weeks" htmlFor="inactivity-minimum">
          <Input id="inactivity-minimum" type="number" min={0} step={1} placeholder="Any" value={minimum} onChange={event => setMinimum(event.target.value)} />
        </FormField>
      </TableFilters>
      <TableSortMenu sort={tableSort.sort} onChange={tableSort.onChange} columns={sortColumns} label="Sort inactivity" />
      {(search || minimum || localBranch !== "all") && <ClearFiltersButton onClick={() => { setSearch(""); setMinimum(""); setBranch("all"); }} />}
    </TableToolbar>
    <section className="space-y-4" aria-labelledby="follow-up-members-title">
      <h2 id="follow-up-members-title" className="text-lg font-semibold text-[#203264]">Members Needing Follow-up <span className="ml-2 text-sm font-medium tabular-nums text-slate-500">{needsFollowUp.length}</span></h2>
      <InactivityTable {...permissions} rows={needsFollowUp} showSummary={false} hideControls sharedSort={tableSort} resetKey={resetKey} group="follow-up" statePrefix="followUp." label="Members needing follow-up" />
    </section>
    <details className="group/regular rounded-xl border border-slate-200 bg-white">
      <summary className="flex cursor-pointer list-none items-center justify-between gap-3 rounded-2xl p-4 font-semibold text-[#203264] focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#5D94E8] [&::-webkit-details-marker]:hidden">
        <span>Regular Members <span className="ml-2 text-sm font-medium tabular-nums text-slate-500">{regularMembers.length}</span></span>
        <ChevronDown aria-hidden="true" className="h-4 w-4 shrink-0 transition-transform group-open/regular:rotate-180" />
      </summary>
      <div className="border-t border-slate-100 p-4">
        <InactivityTable {...permissions} rows={regularMembers} showSummary={false} hideControls sharedSort={tableSort} resetKey={resetKey} group="regular" statePrefix="regular." label="Regular members" />
      </div>
    </details>
  </div>;
}
