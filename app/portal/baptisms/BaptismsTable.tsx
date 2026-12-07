"use client";
import { memberRecordsHref } from "@/lib/member-history-navigation";
import { ListLoadingBoundary } from "@/components/ui/list-loading-boundary";
import { useTableSort } from "@/components/ui/use-table-sort";
import { TableSortMenu } from "@/components/ui/table-sort-menu";
import { memberNameSortKey } from "@/lib/member-name";
import type { ReactNode } from "react";
import { BranchCard } from "@/components/ui/branch-card";
import { TableFilters } from "@/components/ui/table-filters";

import { PageBranchFilter, usePageBranchFilter } from "@/components/ui/page-branch-filter";
import { useListState } from "@/lib/use-list-state";
import { FeedbackMessage } from "@/components/ui/feedback-message";

import { Pagination } from "@/components/ui/pagination";

import { SearchInput, TableToolbar } from "@/components/ui/table-toolbar";

import Link from "@/components/ui/intent-link";
import { filteredModuleSummary } from "@/lib/filtered-module-summary";
import ModuleMiniDashboard, { type ModuleSummary } from "@/components/module-summary";

import {
  ExternalLink,
  UserRound,
  Pencil,
  SearchX,
} from "lucide-react";
import { useEffect, useMemo, useState, useTransition } from "react";

import { refreshBaptismSummary } from "./dashboard-actions";
import { resolveAnalyticsDateRange, validAnalyticsDate } from "@/lib/analytics/date-range";
import { FormField } from "@/components/ui/form-field";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { Input } from "@/components/ui/input";
import { ClearFiltersButton } from "@/components/ui/clear-filters-button";
import { Select } from "@/components/ui/select";
import { MemberAvatar } from "@/components/ui/member-avatar";
import { Tooltip } from "@/components/ui/tooltip";
import { StatusBadge } from "@/components/ui/status-badge";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { TableActionButton } from "@/components/ui/table-action-button";
import { TableColumnFilter } from "@/components/ui/table-column-filter";

import {
  BAPTISM_PAGE_SIZE,
  BAPTISM_TYPES,
  formatBaptismType,
  type BaptismBranch,
  type BaptismRecord,
  type BaptismType,
} from "./types";

type BaptismsTableProps = {
  dashboard?: ModuleSummary;
  allowedTypes?: readonly BaptismType[];
  records: BaptismRecord[];
  branches: BaptismBranch[];
  canUpdateWater: boolean;
  canUpdateHolyGhost: boolean;
};

const baptismTypeVariants: Record<
  BaptismType,
  "warning" | "info"
> = {
  water: "info",
  holy_ghost: "warning",
};

export default function BaptismsTable({
  dashboard,
  allowedTypes = BAPTISM_TYPES,
  records,
  branches,
  canUpdateWater,
  canUpdateHolyGhost,
  actions,
  introduction,
}: BaptismsTableProps & { actions?: ReactNode; introduction?: ReactNode }) {
  const [page,setPage]=useListState("page", 1);
  const [sortBy] = useListState("sortBy", "newest");
  const [search, setSearch] = useListState("search", "");
  const { branch: branchFilter, localBranch, setBranch, showBranch } = usePageBranchFilter(branches);
  const [savedTypeFilter, setTypeFilter] = useListState("typeFilter", "all");
  const singleType = allowedTypes.length === 1 ? allowedTypes[0] : undefined;
  const typeFilter = !singleType && allowedTypes.some(type => type === savedTypeFilter) ? savedTypeFilter : "all";
  const [dateFrom, setDateFrom] = useListState("dateFrom", dashboard?.from??"");
  const [dateTo, setDateTo] = useListState("dateTo", dashboard?.to??"");
  const [range,setRange]=useListState("range", {from:dashboard?.from??"",to:dashboard?.to??"",includeUndated:!dashboard});
  const [summary,setSummary]=useState(dashboard);
  const [rangeError,setRangeError]=useState("");
  const [pending,startTransition]=useTransition();
  const [preset,setPreset]=useListState("preset", "recent");
  useEffect(() => {
    if (!dashboard || !validAnalyticsDate(range.from) || !validAnalyticsDate(range.to) || range.from > range.to || (summary?.from === range.from && summary?.to === range.to)) return;
    let cancelled = false;
    refreshBaptismSummary(range.from, range.to).then(next => {
      if (!cancelled) { setSummary(next); setRangeError(""); }
    }).catch(() => { if (!cancelled) setRangeError("Unable to restore date-range analytics. Apply the range to try again."); });
    return () => { cancelled = true; };
  }, [dashboard, range.from, range.to, summary?.from, summary?.to]);
  function applyRange(event:React.FormEvent<HTMLFormElement>){
    event.preventDefault();setRangeError("");
    if(!validAnalyticsDate(dateFrom)||!validAnalyticsDate(dateTo)||dateFrom>dateTo){setRangeError("Choose a valid start and end date, with From on or before To.");return;}
    startTransition(async()=>{try{
      const next=await refreshBaptismSummary(dateFrom,dateTo);
      setSummary(next);setRange({from:dateFrom,to:dateTo,includeUndated:preset==="all"});setPage(1);
    }catch{setRangeError("Unable to apply date range. Try again.");}});
  }
  function choosePreset(value:string){
    setPreset(value);setRangeError("");
    const today=dashboard?.to??new Date().toLocaleDateString("en-CA",{timeZone:"Asia/Manila"});
    if(value==="recent"){setDateFrom(dashboard?.from??`${today.slice(0,7)}-01`);setDateTo(today);}
    else if(value==="month"){setDateFrom(`${today.slice(0,7)}-01`);setDateTo(today);}
    else if(value==="all"){const dates=records.flatMap(record=>record.baptismDate?[record.baptismDate]:[]).sort(),last=dates[dates.length-1]??today;setDateFrom(dates[0]??today);setDateTo(last>today?last:today);}
    else if(value!=="custom"){const next=resolveAnalyticsDateRange({preset:value as "last_30_days"|"year_to_date"},today);setDateFrom(next.from);setDateTo(next.to);}
  }

  const contextRecords = useMemo(() => {
    const normalizedSearch = search.trim().toLowerCase();
    return records.filter(record => {
        const matchesSearch =
          !normalizedSearch ||
          record.memberName.toLowerCase().includes(normalizedSearch);
        const matchesBranch =
          branchFilter === "all" ||
          record.churchBranchId === branchFilter;
        const matchesType =
          typeFilter === "all" ||
          record.baptismType === typeFilter;

      return matchesSearch && matchesBranch && matchesType;
    });
  }, [records, search, branchFilter, typeFilter]);
  const filteredSummary = useMemo(() => summary && summary.from === range.from && summary.to === range.to ? filteredModuleSummary(summary, contextRecords, { metricsOnly: true }) : undefined, [summary, contextRecords, range.from, range.to]);

  const filteredRecords = useMemo(() => {
    return [...contextRecords]
      .filter((record) => {
        const matchesDateFrom =
          !range.from || (record.baptismDate===null ? range.includeUndated : record.baptismDate >= range.from);
        const matchesDateTo =
          !range.to || (record.baptismDate===null ? range.includeUndated : record.baptismDate <= range.to);

        return matchesDateFrom && matchesDateTo;
      })
      .sort((a, b) => {
        if (sortBy === "name_asc" || sortBy === "name_desc") return (sortBy === "name_desc" ? -1 : 1) * a.memberName.localeCompare(b.memberName) || a.id.localeCompare(b.id);
        if (!a.baptismDate || !b.baptismDate) return compareBaptisms(a, b) || a.id.localeCompare(b.id);
        return (sortBy === "oldest" ? -1 : 1) * compareBaptisms(a, b) || a.id.localeCompare(b.id);
      });
  }, [contextRecords, range, sortBy]);

  const pageSize=BAPTISM_PAGE_SIZE,totalPages=Math.max(1,Math.ceil(filteredRecords.length/pageSize));
  const currentPage=Math.min(page,totalPages);
  const pageRecords=filteredRecords;

  const hasFilters = localBranch !== "all" ||
    search.trim() !== "" ||

    typeFilter !== "all" ||
    dateFrom !== "" ||
    dateTo !== "";
  const hasClearableFilters = localBranch !== "all" || search.trim() !== "" ||  typeFilter !== "all";

  function clearFilters() {
    setBranch("all");
    setPage(1);
    setSearch("");
    setTypeFilter("all");
  }

  const allColumnLabels = ["Baptism Date", "Member", "Baptism Type", "Branch", "Officiated By", "Location"];
  const columnLabels = showBranch ? allColumnLabels : allColumnLabels.filter(label => label !== "Branch");
  const tableSort = useTableSort(columnLabels, () => setPage(1));
  return (
    <div className="space-y-4">
      <BranchCard range={{...range,controls:(<form onSubmit={applyRange} noValidate aria-label="Baptism date range">
        <fieldset aria-labelledby="baptism-range-title" className="rounded-xl border border-slate-200 bg-white p-3 sm:p-4">
          <h2 id="baptism-range-title" className="mb-3 text-sm font-semibold text-[#203264]">Date range</h2>
          <div className="grid grid-cols-1 items-end gap-3 sm:grid-cols-2 sm:grid-cols-2">
            <FormField label="Period" htmlFor="baptism-period" className="col-span-1 sm:col-span-2 lg:col-span-1"><Select id="baptism-period" value={preset} onChange={e=>choosePreset(e.target.value)}><option value="recent">Recent 12 months</option><option value="month">This month</option><option value="last_30_days">Last 30 days</option><option value="year_to_date">Year to date</option><option value="all">All time</option><option value="custom">Custom range</option></Select></FormField>
            <FormField label="From" htmlFor="baptisms-from"><Input id="baptisms-from" type="date" value={dateFrom} max={dateTo||undefined} onChange={(event)=>{setDateFrom(event.target.value);setPreset("custom");}} aria-label="Baptisms from date" aria-invalid={Boolean(rangeError)||undefined}/></FormField>
            <FormField label="To" htmlFor="baptisms-to"><Input id="baptisms-to" type="date" value={dateTo} min={dateFrom||undefined} onChange={(event)=>{setDateTo(event.target.value);setPreset("custom");}} aria-label="Baptisms to date" aria-invalid={Boolean(rangeError)||undefined}/></FormField>
            <Button type="submit" className="col-span-1 sm:col-span-2 lg:col-span-1" loading={pending} disabled={pending}>{pending?"Applying...":"Apply range"}</Button>
          </div>
          {rangeError&&<FeedbackMessage className="mt-2">{rangeError}</FeedbackMessage>}
        </fieldset>
      </form>)}} />
      <ListLoadingBoundary busy={pending || Boolean(summary && !filteredSummary && !rangeError)} title="Updating baptisms...">
      {introduction}

      {summary && !filteredSummary && !rangeError && <p role="status" className="text-sm text-slate-500">Restoring date-range analytics...</p>}
      {filteredSummary && <ModuleMiniDashboard data={filteredSummary} branchId="all" branchName="" metricsOnly singleBaptismType={singleType} />}
      <TableToolbar actions={actions}>
        <SearchInput
            value={search}
            onChange={(event) => {setSearch(event.target.value);setPage(1);}}
            placeholder="Search by member name..."
            aria-label="Search baptism records by member name"
          />





      <TableFilters activeCount={Number(localBranch !== "all") + Number(typeFilter !== "all")}><PageBranchFilter branches={branches} value={localBranch} onChange={value => { setBranch(value); setPage(1); }} />{!singleType && <TableColumnFilter label="Baptism Type" value={typeFilter} onChange={value=>{setTypeFilter(value);setPage(1);}} options={[{ value: "all", label: "All baptism types" }, ...allowedTypes.map((type) => ({ value: type, label: formatBaptismType(type) }))]} />}
</TableFilters>
<TableSortMenu sort={tableSort.sort} onChange={tableSort.onChange} columns={columnLabels} label="Sort baptisms" />
{hasClearableFilters && <ClearFiltersButton onClick={clearFilters} />}
</TableToolbar>

      {records.length === 0 ? (
        <EmptyState
          icon={<SearchX className="h-5 w-5" />}
          title={
            hasFilters
              ? "No matching baptism records"
              : "No baptism records found"
          }
          description={
            hasFilters
              ? "No records match your current search or filters. Try adjusting them."
              : "Create a baptism record to begin building the ministry history."
          }
        />
      ) : (
        <Table stickyColumn={1} pagination={{page:currentPage,pageSize}}  mobileCards className="min-w-[1100px]" sort={tableSort.sort} onSortChange={tableSort.onChange} mobileLabels={columnLabels} mobileSortInToolbar>
          <TableHeader>
            <TableRow>
              <TableHead>Baptism Date</TableHead>
              <TableHead>Member</TableHead>
              <TableHead>Baptism Type</TableHead>
              {showBranch && <TableHead>Branch</TableHead>}
              <TableHead>Officiated By</TableHead>
              <TableHead>Location</TableHead>
              <TableHead aria-label="Recorder" className="w-12 px-2" />
              <TableHead data-actions-column aria-label="Row actions" />
            </TableRow>
          </TableHeader>

          <TableBody>
            {filteredRecords.length === 0 ? (
              <TableRow><TableCell colSpan={columnLabels.length + 2}><p role="status" className="py-3 text-center text-sm text-slate-500">No baptism records match the current filters.</p></TableCell></TableRow>
            ) : pageRecords.map((record) => (
              <TableRow key={record.id} mobile={{title:record.memberName,avatarName:record.memberName,memberStatus:record.memberStatus,subtitle:`${showBranch ? (record.branch?.name ?? "Unknown branch") + " | " : ""}${formatBaptismDate(record.baptismDate)}`,href:memberRecordsHref(record.memberId, "baptisms"),linkLabel:"View History"}}>
                <TableCell data-label="Baptism Date" data-sort-value={record.baptismDate ?? ""} className="whitespace-nowrap">
                  {formatBaptismDate(record.baptismDate)}
                </TableCell>
                <TableCell data-label="Member" data-sort-value={memberNameSortKey(record.memberName, record.memberLastName)}>
                  <Link preserveContext href={memberRecordsHref(record.memberId, "baptisms")} className="inline-flex items-center gap-1.5 font-medium text-[#203264] hover:text-[#365FA6] hover:underline">
                    {record.memberName}<ExternalLink className="size-3.5 shrink-0" aria-hidden="true" />
                  </Link>
                </TableCell>

                <TableCell data-label="Baptism type">
                  <StatusBadge
                    variant={baptismTypeVariants[record.baptismType]}
                  >
                    {formatBaptismType(record.baptismType)}
                  </StatusBadge>
                </TableCell>

                {showBranch && <TableCell data-label="Branch">
                  {record.branch ? (
                    <span className="font-medium text-slate-800">{record.branch.name}</span>
                  ) : (
                    <StatusBadge variant="muted">
                      Unknown branch
                    </StatusBadge>
                  )}
                </TableCell>}

                <TableCell data-label="Officiated by">
                  {record.officiatedBy ?? "—"}
                </TableCell>

                <TableCell data-label="Location">{record.location ?? "—"}</TableCell>

                <TableCell data-label="Recorder" className="w-12 px-2">
                  <Tooltip label={record.recordedByName ? `Recorded by ${record.recordedByName}` : "Baptism recorder"}
                    content={record.recordedByName ? `Recorded by ${record.recordedByName}`
                      : record.recordedBy ? "Recorded by a staff account" : "Recorder not recorded"}>
                    <span aria-hidden="true" className="inline-flex">
                      {record.recordedByName
                        ? <MemberAvatar name={record.recordedByName} status={undefined} showStatus={false} className="size-6 text-[10px]" />
                        : <span className="inline-flex size-6 items-center justify-center rounded-full border border-dashed border-slate-300 bg-slate-50 text-slate-500">
                            <UserRound className="size-3.5" />
                          </span>}
                    </span>
                  </Tooltip>
                </TableCell>

                <TableCell data-label="Actions">
                  {(record.baptismType === "water"
                    ? canUpdateWater
                    : canUpdateHolyGhost) ? (
                    <TableActionButton
                      preserveContext
                      href={`/portal/baptisms/${record.id}/edit`}
                      icon={<Pencil />}
                    >
                      Edit
                    </TableActionButton>
                  ) : (
                    <span className="text-sm text-slate-400">
                      View only
                    </span>
                  )}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      )}
      {filteredRecords.length>0&&<Pagination label="Baptisms pagination" page={currentPage} pageSize={pageSize} total={filteredRecords.length} noun="baptism records" onPageChange={setPage} />}
    </ListLoadingBoundary>
    </div>
  );
}

function compareBaptisms(
  first: BaptismRecord,
  second: BaptismRecord,
) {
  if (!first.baptismDate && !second.baptismDate) return 0;
  if (!first.baptismDate) return 1;
  if (!second.baptismDate) return -1;

  return second.baptismDate.localeCompare(first.baptismDate);
}

function formatBaptismDate(value: string | null) {
  if (!value) return "Date unknown";

  const [year, month, day] = value.split("-").map(Number);

  if (!year || !month || !day) return "Date unknown";

  return new Date(year, month - 1, day).toLocaleDateString(
    "en-PH",
    {
      month: "short",
      day: "numeric",
      year: "numeric",
    },
  );
}
