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
import ModuleMiniDashboard from "@/components/module-summary";

import {
  ExternalLink,
  Pencil,
  SearchX,
  UserRound,
} from "lucide-react";
import { useEffect, useMemo, useState } from "react";

import { filterContributionWorkingSet, paginateContributionRecords, sortContributionRecords, type ContributionWorkingSet } from "./local-list";
import { refreshContributionList } from "./list-actions";
import { contributionListKey, normalizeContributionListQuery, CONTRIBUTION_PAGE_SIZE, CONTRIBUTION_SORT_COLUMNS, type ContributionListPage } from "./list-query";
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
import { MemberAvatar } from "@/components/ui/member-avatar";
import { Tooltip } from "@/components/ui/tooltip";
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
  initialPage: ContributionListPage;
  workingSet?: Promise<ContributionWorkingSet | null>;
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
  initialPage,
  workingSet,
  branches,
  canUpdate,
  actions,
  introduction,
}: ContributionsTableProps & { actions?: ReactNode; introduction?: ReactNode }) {
  const dashboard = initialPage.summary;
  const [page, setPage] = useListState("page", 1);
  const [sortBy] = useListState("sortBy", "newest");
  const [search, setSearch] = useListState("search", "");
  const { branch: branchFilter, localBranch, setBranch, showBranch } = usePageBranchFilter(branches);
  const [typeFilter, setTypeFilter] = useListState("typeFilter", "all");
  const [paymentFilter, setPaymentFilter] = useListState("paymentFilter", "all");
  const [serviceScope, setServiceScope] = useListState("serviceScope", "all");
  const excludeServiceTied = serviceScope === "standalone";
  const [dateFrom, setDateFrom] = useListState("dateFrom", dashboard.from);
  const [dateTo, setDateTo] = useListState("dateTo", dashboard.to);
  const [range, setRange] = useListState("range", {from: dashboard.from, to: dashboard.to});
  const [rangeError, setRangeError] = useState("");
  const [loadError, setLoadError] = useState("");
  const [retry, setRetry] = useState(0);
  const [preset, setPreset] = useListState("preset", "recent");
  const [loaded, setLoaded] = useState({ initialPage, page: initialPage });
  const [preloaded, setPreloaded] = useState<{ source: typeof workingSet; data: ContributionWorkingSet | null }>();
  const allColumnLabels = ["Date","Contributor","Type","Branch","Service","Payment Method","Amount"];
  const columnLabels = showBranch ? allColumnLabels : allColumnLabels.filter(label => label !== "Branch");
  const tableSort = useTableSort(columnLabels, () => setPage(1));
  const sort = tableSort.sort ? `${CONTRIBUTION_SORT_COLUMNS[allColumnLabels.indexOf(columnLabels[tableSort.sort.column])]}_${tableSort.sort.direction}` : sortBy;
  let query = initialPage.query;
  let invalidQuery = false;
  try {
    query = normalizeContributionListQuery({page, search, typeFilter, paymentFilter, excludeServiceTied, from: range.from, to: range.to, sort});
  } catch { invalidQuery = true; }
  const requestKey = contributionListKey(query, branchFilter);
  const initialKey = contributionListKey(initialPage.query, initialPage.branchId);
  useEffect(() => {
    let cancelled = false;
    workingSet?.then(data => {
      if (!cancelled) setPreloaded({ source: workingSet, data });
    });
    return () => { cancelled = true; };
  }, [workingSet]);

  const dataset = preloaded?.source === workingSet && (initialPage.branchId === "all" || initialPage.branchId === branchFilter)
    ? preloaded?.data : null;
  const { from, to, search: querySearch, typeFilter: queryType, paymentFilter: queryPayment, excludeServiceTied: queryExcludeServiceTied, sort: querySort } = query;
  const filtered = useMemo(() => dataset && !invalidQuery
    ? filterContributionWorkingSet(dataset, { from, to, search: querySearch, typeFilter: queryType, paymentFilter: queryPayment, excludeServiceTied: queryExcludeServiceTied }, branchFilter)
    : null, [dataset, invalidQuery, from, to, querySearch, queryType, queryPayment, queryExcludeServiceTied, branchFilter]);
  const sorted = useMemo(() => filtered && sortContributionRecords(filtered.records, querySort), [filtered, querySort]);
  const localPage = sorted && filtered
    ? paginateContributionRecords(sorted, query, branchFilter, filtered.summary, initialPage.dateBounds)
    : null;
  const remotePage = loaded.initialPage === initialPage ? loaded.page : initialPage;
  const current = localPage ?? (requestKey === initialKey ? initialPage : remotePage);
  const matchesRequest = !invalidQuery && requestKey === contributionListKey(current.query, current.branchId);
  const needsRequest = !invalidQuery && !matchesRequest;
  const pending = needsRequest && !loadError;
  useEffect(() => {
    if (!needsRequest) return;
    let cancelled = false;
    setLoadError("");
    const timer = setTimeout(() => {
      refreshContributionList(query, branchFilter).then(next => {
        if (!cancelled) setLoaded({ initialPage, page: next });
      }).catch(() => { if (!cancelled) setLoadError("Unable to update contributions. Try again."); });
    }, querySearch !== remotePage.query.search ? 200 : 0);
    return () => { cancelled = true; clearTimeout(timer); };
  // query and branchFilter are fully represented by requestKey.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [requestKey, initialPage, needsRequest, retry]);
  const records = current.records;
  const summary = current.summary;
  const currentPage = current.page;
  const pageSize = CONTRIBUTION_PAGE_SIZE;
  function applyRange(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!validAnalyticsDate(dateFrom) || !validAnalyticsDate(dateTo) || dateFrom > dateTo) {
      setRangeError("Choose a valid start and end date, with From on or before To."); return;
    }
    setRangeError(""); setLoadError(""); setRange({from: dateFrom, to: dateTo}); setPage(1);
  }
  function choosePreset(value:string){
    setPreset(value);setRangeError("");
    const today=dashboard?.to??new Date().toLocaleDateString("en-CA",{timeZone:"Asia/Manila"});
    if(value==="recent"){setDateFrom(dashboard?.from??`${today.slice(0,7)}-01`);setDateTo(today);}
    else if(value==="month"){setDateFrom(`${today.slice(0,7)}-01`);setDateTo(today);}
    else if(value==="all"){const bounds=current.dateBounds;setDateFrom(bounds.from??today);setDateTo(bounds.to&&bounds.to>today?bounds.to:today);}
    else if(value!=="custom"){const next=resolveAnalyticsDateRange({preset:value as "last_30_days"|"year_to_date"},today);setDateFrom(next.from);setDateTo(next.to);}
  }

  const hasFilters = localBranch !== "all" ||
    search.trim() !== "" ||

    typeFilter !== "all" ||
    paymentFilter !== "all" ||
    excludeServiceTied ||
    dateFrom !== "" ||
    dateTo !== "";
  const hasClearableFilters = localBranch !== "all" || search.trim() !== "" ||  typeFilter !== "all" || paymentFilter !== "all" || excludeServiceTied;

  function clearFilters() {
    setBranch("all");
    setPage(1);
    setSearch("");
    setTypeFilter("all");
    setPaymentFilter("all");
    setServiceScope("all");
  }

  return (
    <div className="space-y-4">
      <BranchCard range={{...range,controls:(<form onSubmit={applyRange} noValidate aria-label="Contribution date range">
        <fieldset aria-labelledby="contribution-range-title" className="rounded-xl border border-slate-200 bg-white p-3 sm:p-4">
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
      <ListLoadingBoundary busy={pending} title="Updating contributions...">
      {introduction}

      {((needsRequest && loadError) || invalidQuery) && <FeedbackMessage>{invalidQuery ? "Choose valid contribution filters and dates." : loadError}{!invalidQuery && <Button type="button" variant="outline" onClick={() => {setLoadError("");setRetry(value => value + 1);}}>Retry</Button>}</FeedbackMessage>}
      {matchesRequest && <ModuleMiniDashboard data={summary} branchId="all" branchName="" metricsOnly />}
      <TableToolbar actions={actions}>
        <SearchInput
            value={search}
            onChange={(event) => {setSearch(event.target.value);setPage(1);}}
            placeholder="Search by contributor name..."
            aria-label="Search contributions by contributor name"
          />





      <TableFilters activeCount={Number(localBranch !== "all") + [typeFilter !== "all", paymentFilter !== "all", excludeServiceTied].filter(Boolean).length}><PageBranchFilter branches={branches} value={localBranch} onChange={value => { setBranch(value); setPage(1); }} /><TableColumnFilter label="Contribution Type" value={typeFilter} onChange={value=>{setTypeFilter(value);setPage(1);}} options={[{ value: "all", label: "All types" }, ...CONTRIBUTION_TYPES.map((type) => ({ value: type, label: formatContributionType(type) }))]} />
<TableColumnFilter label="Payment Method" value={paymentFilter} onChange={value=>{setPaymentFilter(value);setPage(1);}} options={[{ value: "all", label: "All payment methods" }, ...PAYMENT_METHODS.map((method) => ({ value: method, label: formatPaymentMethod(method) }))]} />
<TableColumnFilter label="Service Link" value={serviceScope} onChange={value => { setServiceScope(value); setPage(1); }} options={[
        { value: "all", label: "All contributions" },
        { value: "standalone", label: "Exclude service-linked contributions" },
      ]} />
      </TableFilters>
<TableSortMenu sort={tableSort.sort} onChange={tableSort.onChange} columns={columnLabels} label="Sort contributions" />
{hasClearableFilters && <ClearFiltersButton onClick={clearFilters} />}
</TableToolbar>

      {current.dateBounds.from === null ? (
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
        <Table serverSorted  stickyColumn={1} mobileCards className="min-w-[1280px]" sort={tableSort.sort} onSortChange={tableSort.onChange} mobileLabels={columnLabels} mobileSortInToolbar>
          <TableHeader>
            <TableRow>
              <TableHead>Date</TableHead>
              <TableHead>Contributor</TableHead>
              <TableHead>Type</TableHead>
              {showBranch && <TableHead>Branch</TableHead>}
              <TableHead>Service</TableHead>
              <TableHead>Payment Method</TableHead>
              <TableHead>Amount</TableHead>
              <TableHead aria-label="Recorder" className="w-12 px-2" />
              <TableHead data-actions-column aria-label="Row actions" />
            </TableRow>
          </TableHeader>

          <TableBody>
            {records.length === 0 ? (
              <TableRow><TableCell colSpan={columnLabels.length}><p role="status" className="py-3 text-center text-sm text-slate-500">No contributions match the current filters.</p></TableCell></TableRow>
            ) : records.map((record) => (
              <TableRow key={record.id} mobile={{title:contributorName(record),avatarName:record.contributorType === "member" ? contributorName(record) : undefined,subtitle:`${showBranch ? (record.branch?.name ?? "Unknown branch") + " | " : ""}${formatContributionDate(record.contributionDate)}`,href:record.memberId ? memberRecordsHref(record.memberId, "contributions") : undefined,linkLabel:"View History",details:record.notes ? <p className="break-words text-xs text-slate-600">{record.notes}</p> : null}}>
                <TableCell data-sort-value={record.contributionDate ?? ""} data-label="Date" className="whitespace-nowrap">
                  {formatContributionDate(record.contributionDate)}
                </TableCell>

                <TableCell data-label="Contributor" data-sort-value={record.contributorType === "member" ? memberNameSortKey(contributorName(record), record.memberLastName) : contributorName(record)}>
                  <div className="flex items-start gap-3">

                    <div className="min-w-0">
                      {record.contributorType === "member" && record.memberId ? <Link preserveContext href={memberRecordsHref(record.memberId, "contributions")} className="inline-flex items-center gap-1.5 font-medium text-[#203264] hover:text-[#365FA6] hover:underline">{contributorName(record)}<ExternalLink className="h-3.5 w-3.5 shrink-0" aria-hidden="true" /></Link> : <p className="font-medium text-slate-900">{contributorName(record)}</p>}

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

                {showBranch && <TableCell data-label="Branch">
                  {record.branch ? (
                    <span className="font-medium text-slate-800">{record.branch.name}</span>
                  ) : (
                    <StatusBadge variant="muted">
                      Unknown branch
                    </StatusBadge>
                  )}
                </TableCell>}

                <TableCell data-label="Service">
                  {record.serviceName ?? "—"}
                </TableCell>

                <TableCell data-label="Payment method">
                  {formatPaymentMethod(record.paymentMethod)}
                </TableCell>

                <TableCell data-sort-value={record.amount} data-label="Amount" className="whitespace-nowrap font-semibold text-slate-900">
                  {formatAmount(record.amount)}
                </TableCell>

                <TableCell data-label="Recorder" className="w-12 px-2">
                  <Tooltip label={record.recordedByName ? `Recorded by ${record.recordedByName}` : "Contribution recorder"} content={record.recordedByName
                    ? `Recorded by ${record.recordedByName}`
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
      {current.total>0&&<Pagination label="Contributions pagination" page={currentPage} pageSize={pageSize} total={current.total} noun="contributions" onPageChange={setPage} />}
    </ListLoadingBoundary>
    </div>
  );
}

export function formatAmount(value: string | number) {
  return formatContributionAmount(value);
}

const contributionDate = new Intl.DateTimeFormat("en-PH", {
  month: "short", day: "numeric", year: "numeric",
});

function formatContributionDate(value: string) {
  const [year, month, day] = value.split("-").map(Number);

  if (!year || !month || !day) return "—";

  return contributionDate.format(new Date(year, month - 1, day));
}
