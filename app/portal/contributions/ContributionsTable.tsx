"use client";
import { ListLoadingBoundary } from "@/components/ui/list-loading-boundary";
import { useTableSort } from "@/components/ui/use-table-sort";
import { TableSortMenu } from "@/components/ui/table-sort-menu";
import { memberNameSortKey } from "@/lib/member-name";
import type { ReactNode } from "react";
import { BranchCard } from "@/components/ui/branch-card";
import { compareTableValues } from "@/lib/table-values";
import { TableFilters } from "@/components/ui/table-filters";

import { usePortalBranch } from "@/components/portal-branch-context";
import { useListState } from "@/lib/use-list-state";
import { FeedbackMessage } from "@/components/ui/feedback-message";

import { Pagination } from "@/components/ui/pagination";

import { SearchInput, TableToolbar } from "@/components/ui/table-toolbar";

import Link from "@/components/ui/intent-link";
import { filteredModuleSummary } from "@/lib/filtered-module-summary";
import ModuleMiniDashboard, { type ModuleSummary } from "@/components/module-summary";

import {
  ExternalLink,
  Pencil,
  SearchX,
} from "lucide-react";
import { useEffect, useMemo, useState, useTransition } from "react";

import { refreshContributionSummary } from "./dashboard-actions";
import { resolveAnalyticsDateRange, validAnalyticsDate } from "@/lib/analytics/date-range";
import { FormField } from "@/components/ui/form-field";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { Input } from "@/components/ui/input";
import { ClearFiltersButton } from "@/components/ui/clear-filters-button";
import { Select } from "@/components/ui/select";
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
  CONTRIBUTION_TYPES,
  contributorName,
  formatContributionAmount,
  formatContributionType,
  formatPaymentMethod,
  PAYMENT_METHODS,
  type ContributionBranch,
  type ContributionRecord,
} from "./types";

type ContributionsTableProps = {
  dashboard?: ModuleSummary;
  records: ContributionRecord[];
  branches: ContributionBranch[];
  canUpdate: boolean;
};

const contributionTypeVariants: Record<
  ContributionRecord["contributionType"],
  "success" | "info" | "muted"
> = {
  tithe: "success",
  love_offering: "info",
  other: "muted",
};

export default function ContributionsTable({
  dashboard,
  records,
  branches,
  canUpdate,
  actions,
  introduction,
}: ContributionsTableProps & { actions?: ReactNode; introduction?: ReactNode }) {
  const [page,setPage]=useListState("page", 1);
  const [sortBy] = useListState("sortBy", "newest");
  const [search, setSearch] = useListState("search", "");
  const branchFilter = usePortalBranch().branchId ?? "all";
  const [typeFilter, setTypeFilter] = useListState("typeFilter", "all");
  const [paymentFilter, setPaymentFilter] = useListState("paymentFilter", "all");
  const [dateFrom, setDateFrom] = useListState("dateFrom", dashboard?.from??"");
  const [dateTo, setDateTo] = useListState("dateTo", dashboard?.to??"");
  const [range,setRange]=useListState("range", {from:dashboard?.from??"",to:dashboard?.to??""});
  const [summary,setSummary]=useState(dashboard);
  const [rangeError,setRangeError]=useState("");
  const [pending,startTransition]=useTransition();
  const [preset,setPreset]=useListState("preset", "recent");
  useEffect(() => {
    if (!dashboard || !validAnalyticsDate(range.from) || !validAnalyticsDate(range.to) || range.from > range.to || (summary?.from === range.from && summary?.to === range.to)) return;
    let cancelled = false;
    refreshContributionSummary(range.from, range.to).then(next => {
      if (!cancelled) { setSummary(next); setRangeError(""); }
    }).catch(() => { if (!cancelled) setRangeError("Unable to restore date-range analytics. Apply the range to try again."); });
    return () => { cancelled = true; };
  }, [dashboard, range.from, range.to, summary?.from, summary?.to]);
  function applyRange(event:React.FormEvent<HTMLFormElement>){
    event.preventDefault();setRangeError("");
    if(!validAnalyticsDate(dateFrom)||!validAnalyticsDate(dateTo)||dateFrom>dateTo){setRangeError("Choose a valid start and end date, with From on or before To.");return;}
    startTransition(async()=>{try{
      const next=await refreshContributionSummary(dateFrom,dateTo);
      setSummary(next);setRange({from:dateFrom,to:dateTo});setPage(1);
    }catch{setRangeError("Unable to apply date range. Try again.");}});
  }
  function choosePreset(value:string){
    setPreset(value);setRangeError("");
    const today=dashboard?.to??new Date().toLocaleDateString("en-CA",{timeZone:"Asia/Manila"});
    if(value==="recent"){setDateFrom(dashboard?.from??`${today.slice(0,7)}-01`);setDateTo(today);}
    else if(value==="month"){setDateFrom(`${today.slice(0,7)}-01`);setDateTo(today);}
    else if(value==="all"){const dates=records.map(record=>record.contributionDate).sort(),last=dates[dates.length-1]??today;setDateFrom(dates[0]??today);setDateTo(last>today?last:today);}
    else if(value!=="custom"){const next=resolveAnalyticsDateRange({preset:value as "last_30_days"|"year_to_date"},today);setDateFrom(next.from);setDateTo(next.to);}
  }

  const contextRecords = useMemo(() => {
    const normalizedSearch = search.trim().toLowerCase();
    return records.filter(record => {
        const name = contributorName(record);
        const matchesSearch =
          !normalizedSearch ||
          name.toLowerCase().includes(normalizedSearch);
        const matchesBranch =
          branchFilter === "all" ||
          record.churchBranchId === branchFilter;
        const matchesType =
          typeFilter === "all" ||
          record.contributionType === typeFilter;
        const matchesPayment =
          paymentFilter === "all" ||
          record.paymentMethod === paymentFilter;

      return matchesSearch && matchesBranch && matchesType && matchesPayment;
    });
  }, [records, search, branchFilter, typeFilter, paymentFilter]);
  const filteredSummary = useMemo(() => summary && summary.from === range.from && summary.to === range.to ? filteredModuleSummary(summary, contextRecords) : undefined, [summary, contextRecords, range.from, range.to]);

  const filteredRecords = useMemo(() => {
    return [...contextRecords]
      .filter((record) => {
        const matchesDateFrom =
          !range.from || record.contributionDate >= range.from;
        const matchesDateTo =
          !range.to || record.contributionDate <= range.to;

        return matchesDateFrom && matchesDateTo;
      })
      .sort((a, b) => {
        if (sortBy === "name_asc" || sortBy === "name_desc") return (sortBy === "name_desc" ? -1 : 1) * contributorName(a).localeCompare(contributorName(b)) || a.id.localeCompare(b.id);
        if (sortBy === "amount_asc" || sortBy === "amount_desc") return (sortBy === "amount_desc" ? -1 : 1) * compareTableValues(String(a.amount), String(b.amount)) || compareContributions(a, b) || a.id.localeCompare(b.id);
        return (sortBy === "oldest" ? -1 : 1) * compareContributions(a, b) || a.id.localeCompare(b.id);
      });
  }, [contextRecords, range, sortBy]);

  const pageSize=10;
  const totalPages=Math.max(1,Math.ceil(filteredRecords.length/pageSize));
  const currentPage=Math.min(page,totalPages);
  const pageRecords=filteredRecords;

  const hasFilters =
    search.trim() !== "" ||

    typeFilter !== "all" ||
    paymentFilter !== "all" ||
    dateFrom !== "" ||
    dateTo !== "";
  const hasClearableFilters = search.trim() !== "" ||  typeFilter !== "all" || paymentFilter !== "all";

  function clearFilters() {
    setPage(1);
    setSearch("");
    setTypeFilter("all");
    setPaymentFilter("all");
  }

  const columnLabels = ["Date","Contributor","Type","Branch","Service","Payment Method","Amount","Recorded By","Actions"];
  const tableSort = useTableSort(columnLabels, () => setPage(1));
  return (
    <div className="space-y-4">
      <BranchCard range={{...range,controls:(<form onSubmit={applyRange} noValidate aria-label="Contribution date range">
        <fieldset aria-labelledby="contribution-range-title" className="rounded-2xl border border-slate-200 bg-white p-3 sm:p-4">
          <h2 id="contribution-range-title" className="mb-3 text-sm font-semibold text-[#203264]">Date range</h2>
          <div className="grid grid-cols-1 items-end gap-3 sm:grid-cols-2 sm:grid-cols-2">
            <FormField label="Period" htmlFor="contribution-period" className="col-span-1 sm:col-span-2 lg:col-span-1"><Select id="contribution-period" value={preset} onChange={e=>choosePreset(e.target.value)}><option value="recent">Recent 6 months</option><option value="month">This month</option><option value="last_30_days">Last 30 days</option><option value="year_to_date">Year to date</option><option value="all">All time</option><option value="custom">Custom range</option></Select></FormField>
            <FormField label="From" htmlFor="contributions-from"><Input id="contributions-from" type="date" value={dateFrom} max={dateTo||undefined} onChange={(event)=>{setDateFrom(event.target.value);setPreset("custom");}} aria-label="Contributions from date" aria-invalid={Boolean(rangeError)||undefined}/></FormField>
            <FormField label="To" htmlFor="contributions-to"><Input id="contributions-to" type="date" value={dateTo} min={dateFrom||undefined} onChange={(event)=>{setDateTo(event.target.value);setPreset("custom");}} aria-label="Contributions to date" aria-invalid={Boolean(rangeError)||undefined}/></FormField>
            <Button type="submit" className="col-span-1 sm:col-span-2 lg:col-span-1" loading={pending} disabled={pending}>{pending?"Applying...":"Apply range"}</Button>
          </div>
          {rangeError&&<FeedbackMessage className="mt-2">{rangeError}</FeedbackMessage>}
        </fieldset>
      </form>)}} />
      <ListLoadingBoundary busy={pending || Boolean(summary && !filteredSummary && !rangeError)} title="Updating contributions...">
      {introduction}

      {summary && !filteredSummary && !rangeError && <p role="status" className="text-sm text-slate-500">Restoring date-range analytics...</p>}
      {filteredSummary && <ModuleMiniDashboard data={filteredSummary} branchId="all" branchName={branchFilter === "all" ? "All accessible branches" : branches.find(b => b.id === branchFilter)?.name ?? "Selected branch"} />}
      <TableToolbar actions={actions}>
        <SearchInput
            value={search}
            onChange={(event) => {setSearch(event.target.value);setPage(1);}}
            placeholder="Search by contributor name..."
            aria-label="Search contributions by contributor name"
          />





      <TableFilters activeCount={[typeFilter !== "all", paymentFilter !== "all"].filter(Boolean).length}><TableColumnFilter label="Contribution Type" value={typeFilter} onChange={value=>{setTypeFilter(value);setPage(1);}} options={[{ value: "all", label: "All types" }, ...CONTRIBUTION_TYPES.map((type) => ({ value: type, label: formatContributionType(type) }))]} />
<TableColumnFilter label="Payment Method" value={paymentFilter} onChange={value=>{setPaymentFilter(value);setPage(1);}} options={[{ value: "all", label: "All payment methods" }, ...PAYMENT_METHODS.map((method) => ({ value: method, label: formatPaymentMethod(method) }))]} />
</TableFilters>
<TableSortMenu sort={tableSort.sort} onChange={tableSort.onChange} columns={columnLabels.filter(label => label !== "Actions")} label="Sort contributions" />
{hasClearableFilters && <ClearFiltersButton onClick={clearFilters} />}
</TableToolbar>

      {records.length === 0 ? (
        <EmptyState
          icon={<SearchX className="h-5 w-5" />}
          title={hasFilters ? "No matching contributions" : "No contributions found"}
          description={
            hasFilters
              ? "No contributions match your current search or filters. Try adjusting them."
              : "Record a contribution to begin building the branch financial history."
          }
        />
      ) : (
        <Table  pagination={{page:currentPage,pageSize}}  stickyColumn={1} mobileCards className="min-w-[1280px]" sort={tableSort.sort} onSortChange={tableSort.onChange} mobileLabels={columnLabels} mobileSortInToolbar>
          <TableHeader>
            <TableRow>
              <TableHead>Date</TableHead>
              <TableHead>Contributor</TableHead>
              <TableHead>Type</TableHead>
              <TableHead>Branch</TableHead>
              <TableHead>Service</TableHead>
              <TableHead>Payment Method</TableHead>
              <TableHead>Amount</TableHead>
              <TableHead>Recorded By</TableHead>
              <TableHead>Actions</TableHead>
            </TableRow>
          </TableHeader>

          <TableBody>
            {filteredRecords.length === 0 ? (
              <TableRow><TableCell colSpan={9}><p role="status" className="py-3 text-center text-sm text-slate-500">No contributions match the current filters.</p></TableCell></TableRow>
            ) : pageRecords.map((record) => (
              <TableRow key={record.id} mobile={{title:contributorName(record),avatarName:record.contributorType === "member" ? contributorName(record) : undefined,subtitle:`${record.branch?.name ?? "Unknown branch"} | ${formatContributionDate(record.contributionDate)}`,href:record.memberId ? `/portal/contributions/member/${record.memberId}?returnTo=/portal/contributions` : undefined,linkLabel:"View History",details:record.notes ? <p className="break-words text-xs text-slate-600">{record.notes}</p> : null}}>
                <TableCell data-sort-value={record.contributionDate ?? ""} data-label="Date" className="whitespace-nowrap">
                  {formatContributionDate(record.contributionDate)}
                </TableCell>

                <TableCell data-label="Contributor" data-sort-value={record.contributorType === "member" ? memberNameSortKey(contributorName(record), record.memberLastName) : contributorName(record)}>
                  <div className="flex items-start gap-3">

                    <div className="min-w-0">
                      {record.contributorType === "member" && record.memberId ? <Link preserveContext href={`/portal/contributions/member/${record.memberId}?returnTo=/portal/contributions`} className="inline-flex items-center gap-1.5 font-medium text-[#203264] hover:text-[#365FA6] hover:underline">{contributorName(record)}<ExternalLink className="h-3.5 w-3.5 shrink-0" aria-hidden="true" /></Link> : <p className="font-medium text-slate-900">{contributorName(record)}</p>}

                      <p className="text-xs text-slate-500">{formatContributionType(record.contributorType)}{record.contributorType === "member" && record.memberHomeBranchName ? ` · ${record.memberHomeBranchName}` : ""}</p>
                      {record.notes && (
                        <p className="mt-1 max-w-xs truncate text-xs text-slate-500">
                          {record.notes}
                        </p>
                      )}
                    </div>
                  </div>
                </TableCell>

                <TableCell data-label="Type">
                  <StatusBadge
                    variant={
                      contributionTypeVariants[
                        record.contributionType
                      ]
                    }
                  >
                    {formatContributionType(record.contributionType)}
                  </StatusBadge>
                </TableCell>

                <TableCell data-label="Branch">
                  {record.branch ? (
                    <div>
                      <p className="font-medium text-slate-800">
                        {record.branch.name}
                      </p>

                      {record.branch.code && (
                        <p className="mt-1 text-xs text-slate-500">
                          {record.branch.code}
                        </p>
                      )}
                    </div>
                  ) : (
                    <StatusBadge variant="muted">
                      Unknown branch
                    </StatusBadge>
                  )}
                </TableCell>

                <TableCell data-label="Service">
                  {record.serviceName ?? "—"}
                </TableCell>

                <TableCell data-label="Payment method">
                  {formatPaymentMethod(record.paymentMethod)}
                </TableCell>

                <TableCell data-sort-value={record.amount} data-label="Amount" className="whitespace-nowrap font-semibold text-slate-900">
                  {formatAmount(record.amount)}
                </TableCell>

                <TableCell data-label="Recorded by">
                  {record.recordedByName ??
                    (record.recordedBy ? "Staff account" : "—")}
                </TableCell>

                <TableCell data-label="Actions">
                  {canUpdate ? (
                    <TableActionButton
                      preserveContext
                      href={`/portal/contributions/${record.id}/edit`}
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
      {filteredRecords.length>0&&<Pagination label="Contributions pagination" page={currentPage} pageSize={10} total={filteredRecords.length} noun="contributions" onPageChange={setPage} />}
    </ListLoadingBoundary>
    </div>
  );
}

function compareContributions(
  first: ContributionRecord,
  second: ContributionRecord,
) {
  return second.contributionDate.localeCompare(
    first.contributionDate,
  );
}

export function formatAmount(value: string | number) {
  return formatContributionAmount(value);
}

function formatContributionDate(value: string) {
  const [year, month, day] = value.split("-").map(Number);

  if (!year || !month || !day) return "—";

  return new Date(year, month - 1, day).toLocaleDateString(
    "en-PH",
    {
      month: "short",
      day: "numeric",
      year: "numeric",
    },
  );
}
