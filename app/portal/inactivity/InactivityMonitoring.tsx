"use client";

import { useId, useMemo, type ComponentProps } from "react";
import { ScrollableTabs } from "@/components/ui/scrollable-tabs";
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
  const [selected, setSelected] = useListState("inactivityTab", "follow-up");
  const tabId = useId();
  const { branch, localBranch, setBranch } = usePageBranchFilter();
  const filtered = useMemo(() => filterInactivityRows(branch === "all" ? rows : rows.filter(row => row.branchId === branch), {
    search, status: "all", minimumAbsences: Number(minimum) || 0,
  }), [rows, search, minimum, branch]);
  const needsFollowUp = filtered.filter(row => getAttendanceFlag(row) === "needs_follow_up");
  const regularMembers = filtered.filter(row => getAttendanceFlag(row) !== "needs_follow_up");
  const tabs = [
    { key: "follow-up", label: "Members Needing Follow-up", tableLabel: "Members needing follow-up", statePrefix: "followUp.", rows: needsFollowUp },
    { key: "regular", label: "Regular Members", tableLabel: "Regular members", statePrefix: "regular.", rows: regularMembers },
  ] as const;
  const active = tabs.find(tab => tab.key === selected) ?? tabs[0];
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
    <ScrollableTabs label="Inactivity groups" active={active.key}>
      <div role="tablist" aria-label="Inactivity groups" className="ui-tab-list flex w-max max-w-none">
        {tabs.map((tab, index) => <button key={tab.key} id={`${tabId}-${tab.key}`} type="button" role="tab"
          className="ui-tab-trigger" aria-controls={`${tabId}-${tab.key}-panel`}
          aria-selected={tab.key === active.key} tabIndex={tab.key === active.key ? 0 : -1}
          onClick={() => setSelected(tab.key)}
          onKeyDown={event => {
            const next = event.key === "ArrowRight" ? (index + 1) % tabs.length
              : event.key === "ArrowLeft" ? (index + tabs.length - 1) % tabs.length
              : event.key === "Home" ? 0 : event.key === "End" ? tabs.length - 1 : null;
            if (next === null) return;
            event.preventDefault();
            setSelected(tabs[next].key);
            document.getElementById(`${tabId}-${tabs[next].key}`)?.focus({ preventScroll: true });
          }}>
          {tab.label} <span className="ml-1 tabular-nums text-slate-500">{tab.rows.length}</span>
        </button>)}
      </div>
    </ScrollableTabs>
    {tabs.map(tab => <section key={tab.key} id={`${tabId}-${tab.key}-panel`} role="tabpanel"
      aria-labelledby={`${tabId}-${tab.key}`} tabIndex={0} hidden={tab.key !== active.key}>
      <InactivityTable {...permissions} rows={tab.rows} showSummary={false} hideControls sharedSort={tableSort}
        resetKey={resetKey} group={tab.key} statePrefix={tab.statePrefix} label={tab.tableLabel} />
    </section>)}
  </div>;
}
