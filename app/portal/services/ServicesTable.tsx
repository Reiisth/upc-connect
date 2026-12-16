"use client";

import { Suspense, use, useId, useMemo, type ReactNode } from "react";
import { CalendarDays, ChevronDown, ClipboardCheck, ExternalLink, MapPin, SearchX, UserRound } from "lucide-react";
import { BranchCard } from "@/components/ui/branch-card";
import { Card, standardCardPadding } from "@/components/ui/card";
import { ClearFiltersButton } from "@/components/ui/clear-filters-button";
import { EmptyState } from "@/components/ui/empty-state";
import Link from "@/components/ui/intent-link";
import { MemberAvatar } from "@/components/ui/member-avatar";
import { PageBranchFilter, usePageBranchFilter } from "@/components/ui/page-branch-filter";
import { Pagination } from "@/components/ui/pagination";
import { useRecordDateRange } from "@/components/ui/record-date-range";
import { RowActionsMenu } from "@/components/ui/row-actions-menu";
import { ScrollableTabs } from "@/components/ui/scrollable-tabs";
import { Skeleton } from "@/components/ui/skeleton";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { TableActionButton } from "@/components/ui/table-action-button";
import { TableColumnFilter } from "@/components/ui/table-column-filter";
import { TableFilters } from "@/components/ui/table-filters";
import { TableSortMenu } from "@/components/ui/table-sort-menu";
import { SearchInput, TableToolbar } from "@/components/ui/table-toolbar";
import { useTableSort } from "@/components/ui/use-table-sort";
import { Tooltip } from "@/components/ui/tooltip";
import { serviceTimestamp } from "@/lib/manila-time";
import { formatServiceDate, formatServiceDuration, formatStartTime, serviceDurationMinutes } from "@/lib/service-formatting";
import { compareTableValues } from "@/lib/table-values";
import { useListState } from "@/lib/use-list-state";
import ServiceLifecycleActions from "./ServiceLifecycleActions";
import { DeleteServiceAction } from "./DeleteServiceAction";
import ServiceStatusIcon from "./ServiceStatusIcon";
import { formatServiceStatus, formatServiceType, SERVICE_STATUSES, type ServiceBranch, type ServiceRecord, type ServiceStatus, type ServiceTypeOption } from "./types";

const sections = [
  { status: "ongoing", title: "Ongoing services" },
  { status: "scheduled", title: "Scheduled services" },
  { status: "completed", title: "Completed services" },
  { status: "cancelled", title: "Cancelled services" },
] as const;

const pageSize = 10;
const tabs = sections.slice(0, 3);
const sectionOrder = { ongoing: 0, scheduled: 1, completed: 2, cancelled: 3 };
const firstPages = { ongoing: 1, scheduled: 1, completed: 1, cancelled: 1 };

export default function ServicesTable({
  services, creators, serviceTypes, serviceTypeNames, branches, canEdit, canDelete, canManageAttendance, canRecordAttendance, actions,
}: {
  services: ServiceRecord[];
  creators?: Promise<Record<string, string>>;
  serviceTypes: ServiceTypeOption[];
  serviceTypeNames: Record<string, string>;
  branches: ServiceBranch[];
  canEdit: boolean;
  canDelete?: boolean;
  canManageAttendance: boolean;
  canRecordAttendance?: boolean;
  actions?: ReactNode;
}) {
  const [pages, setPages] = useListState<Record<ServiceStatus, number>>("servicePages", firstPages);
  const [search, setSearch] = useListState("search", "");
  const [typeFilter, setTypeFilter] = useListState("typeFilter", "all");
  const [statusFilter, setStatusFilter] = useListState("statusFilter", "all");
  const [selectedTab, setSelectedTab] = useListState("serviceTab", "ongoing");
  const tabId = useId();
  const activeTab = tabs.find(tab => tab.status === selectedTab)?.status ?? "ongoing";
  const { branch, localBranch, setBranch, showBranch } = usePageBranchFilter(branches);
  const resetPages = () => setPages(firstPages);
  const dates = useRecordDateRange("serviceRange", resetPages);
  const allColumns = ["Service", "Type", ...(canManageAttendance ? ["Present"] : []), "Date", "Time", "Duration", "Branch"];
  const columns = showBranch ? allColumns : allColumns.slice(0, -1);
  const { sort: selectedSort, onChange: setSort } = useTableSort(allColumns, resetPages);
  const sort = selectedSort && selectedSort.column < columns.length ? selectedSort : null;
  const sortColumn = sort ? columns[sort.column] : undefined;
  const sortDirection = sort?.direction;
  const { from, to } = dates.range;
  const normalizedSearch = search.trim().toLowerCase();
  const filterCount = Number(localBranch !== "all") + Number(typeFilter !== "all") + Number(statusFilter !== "all");
  const hasFilters = Boolean(filterCount || dates.active || normalizedSearch);

  const filteredServices = useMemo(() => services.filter(service =>
    (!normalizedSearch || service.name.toLowerCase().includes(normalizedSearch)) &&
    (branch === "all" || service.churchBranchId === branch) &&
    (typeFilter === "all" || service.serviceType === typeFilter) &&
    (statusFilter === "all" || service.status === statusFilter) &&
    (!from || service.serviceDate >= from) && (!to || service.serviceDate <= to)
  ).sort((a, b) => {
    if (a.status !== b.status) return sectionOrder[a.status] - sectionOrder[b.status];
    const value = (service: ServiceRecord) => {
      switch (sortColumn) {
        case "Type": return formatServiceType(service.serviceType, serviceTypeNames);
        case "Present": return String(service.presentCount ?? "");
        case "Date": return service.serviceDate;
        case "Time": return service.startTime ?? "";
        case "Duration": return String(serviceDurationMinutes(service.serviceDate, service.startTime, service.endedAt) ?? "");
        case "Branch": return service.branch?.name ?? "";
        default: return service.name;
      }
    };
    const comparison = sortColumn === undefined
      ? (a.status === "scheduled" ? 1 : -1) * (serviceTimestamp(a.serviceDate, a.startTime) - serviceTimestamp(b.serviceDate, b.startTime))
      : (sortDirection === "desc" ? -1 : 1) * compareTableValues(value(a), value(b));
    return comparison || a.id.localeCompare(b.id);
  }), [services, branch, normalizedSearch, typeFilter, statusFilter, from, to, sortColumn, sortDirection, serviceTypeNames]);

  const counts = { ongoing: 0, scheduled: 0, completed: 0, cancelled: 0 };
  for (const service of filteredServices) counts[service.status]++;

  function selectTab(status: ServiceStatus) {
    setSelectedTab(status);
    setStatusFilter("all");
  }

  function clearFilters() {
    setBranch("all");
    dates.clear();
    setSearch("");
    setTypeFilter("all");
    setStatusFilter("all");
    resetPages();
  }

  return <div className="space-y-4">
    <BranchCard range={{ ...dates.range, controls: dates.controls }} />
    <TableToolbar actions={actions}>
      <SearchInput value={search} onChange={event => { setSearch(event.target.value); resetPages(); }}
        placeholder="Search by service name..." aria-label="Search services" />
      <TableFilters activeCount={filterCount}>
        <PageBranchFilter branches={branches} value={localBranch} onChange={value => { setBranch(value); resetPages(); }} />
        <TableColumnFilter label="Service Status" value={statusFilter} onChange={value => {
          setStatusFilter(value);
          if (value !== "all") setSelectedTab(value === "cancelled" ? "completed" : value);
          resetPages();
        }}
          options={[{ value: "all", label: "All statuses" }, ...SERVICE_STATUSES.map(status => ({ value: status, label: formatServiceStatus(status) }))]} />
        <TableColumnFilter label="Service Type" value={typeFilter} onChange={value => { setTypeFilter(value); resetPages(); }}
          options={[{ value: "all", label: "All types" }, ...serviceTypes.map(type => ({ value: type.key, label: type.name }))]} />
      </TableFilters>
      <TableSortMenu sort={sort} onChange={setSort} columns={columns} label="Sort services" showOnDesktop />
      {hasFilters && <ClearFiltersButton onClick={clearFilters} />}
    </TableToolbar>

    <ScrollableTabs active={activeTab}>
      <div className="ui-tab-list flex w-max max-w-none" role="tablist" aria-label="Service status">
        {tabs.map(({ status, title }, index) => <button key={status} type="button" role="tab"
          id={`${tabId}-${status}`} aria-controls={`${tabId}-panel`} aria-selected={activeTab === status}
          tabIndex={activeTab === status ? 0 : -1} className="ui-tab-trigger" onClick={() => selectTab(status)}
          onKeyDown={event => {
            const next = { ArrowLeft: (index + tabs.length - 1) % tabs.length, ArrowRight: (index + 1) % tabs.length, Home: 0, End: tabs.length - 1 }[event.key];
            if (next === undefined) return;
            event.preventDefault();
            const nextStatus = tabs[next].status;
            selectTab(nextStatus);
            document.getElementById(`${tabId}-${nextStatus}`)?.focus();
          }}>
          {title} <span className="text-xs tabular-nums" aria-label={`${counts[status]} services`}>{counts[status]}</span>
        </button>)}
      </div>
    </ScrollableTabs>

    <div role="tabpanel" id={`${tabId}-panel`} aria-labelledby={`${tabId}-${activeTab}`} tabIndex={0} className="space-y-4">
    {!filteredServices.length && hasFilters
      ? <EmptyState icon={<SearchX className="size-5" />} title="No matching services"
          description="Try changing your search or filters." />
      : sections.filter(({ status }) => status === activeTab || (activeTab === "completed" && status === "cancelled" && counts.cancelled > 0)).map(({ status, title }) => {
        const matches = filteredServices.filter(service => service.status === status);
        if (!matches.length && status === "completed" && statusFilter === "cancelled") return null;
        const page = Math.max(1, Math.min(pages[status], Math.ceil(matches.length / pageSize)));
        const visible = matches.slice((page - 1) * pageSize, page * pageSize);
        const content = matches.length ? <>
          {status === "completed" ? <Table className="min-w-[580px] [&_td]:px-3 [&_td]:py-1.5 [&_th]:px-3 [&_th]:py-1" serverSorted sort={sort} onSortChange={setSort}>
            <TableHeader><TableRow>
              {columns.map(label => <TableHead key={label}>{label}</TableHead>)}
              {(canManageAttendance || canDelete) && <TableHead data-actions-column aria-label="Row actions" />}
              <TableHead className="w-px" aria-label="Created by" />
            </TableRow></TableHeader>
            <TableBody>{visible.map(service => {
              const minutes = serviceDurationMinutes(service.serviceDate, service.startTime, service.endedAt);
              return <TableRow key={service.id}>
              <TableCell>
                <Link preserveContext href={`/portal/services/${service.id}`} className="font-medium text-[#203264] hover:underline">
                  {service.name}<ExternalLink className="ml-1.5 inline size-3.5 align-middle" aria-hidden="true" />
                </Link>
              </TableCell>
              <TableCell>{formatServiceType(service.serviceType, serviceTypeNames)}</TableCell>
              {canManageAttendance && <TableCell>{service.presentCount ?? "—"}</TableCell>}
              <TableCell className="whitespace-nowrap tabular-nums">{formatServiceDate(service.serviceDate)}</TableCell>
              <TableCell className="whitespace-nowrap tabular-nums">{formatStartTime(service.startTime)}</TableCell>
              <TableCell className="whitespace-nowrap tabular-nums">{minutes === null ? "—" : formatServiceDuration(minutes)}</TableCell>
              {showBranch && <TableCell>{service.branch?.name ?? "Unknown branch"}</TableCell>}
              {(canManageAttendance || canDelete) && <TableCell data-label="Actions">
                {canManageAttendance && <TableActionButton href={`/portal/services/${service.id}?tab=attendance`} preserveContext icon={<ClipboardCheck />}>View attendance</TableActionButton>}
                {canDelete && service.status !== "completed" && <DeleteServiceAction serviceId={service.id} name={service.name} />}
              </TableCell>}
              <TableCell className="w-px text-center">
                <Suspense fallback={<Skeleton className="mx-auto size-6 rounded-full" />}>
                  <ServiceCreator service={service} creators={creators} label="Created by" />
                </Suspense>
              </TableCell>
              </TableRow>;
            })}</TableBody>
          </Table> : <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
            {visible.map(service => {
              const canChangeStatus = canEdit && (status === "scheduled" || status === "ongoing");
              return <Card key={service.id} className={`flex min-w-0 flex-col gap-3 ${standardCardPadding}`}>
                <div className="flex items-center gap-2">
                  <ServiceStatusIcon status={status} />
                  {status !== "cancelled" && <div className="ml-auto flex items-center">
                    <Suspense fallback={<Skeleton className="size-6 rounded-full" />}>
                      <ServiceCreator service={service} creators={creators} label="Scheduled by" />
                    </Suspense>
                  </div>}
                  {(canChangeStatus || (canDelete && service.status !== "completed")) && <RowActionsMenu>
                    {canChangeStatus && <ServiceLifecycleActions id={service.id} status={status} />}
                    {canDelete && service.status !== "completed" && <DeleteServiceAction serviceId={service.id} name={service.name} />}
                  </RowActionsMenu>}
                </div>
                <div>
                  <h3 className="break-words text-base font-semibold text-[#203264]">
                    <Link preserveContext href={`/portal/services/${service.id}`} className="hover:underline">
                      {service.name}<ExternalLink className="ml-1.5 inline size-3.5 align-middle" aria-hidden="true" />
                    </Link>
                  </h3>
                  <p className="text-sm text-slate-600">{formatServiceType(service.serviceType, serviceTypeNames)}</p>
                </div>
                <div className="space-y-1 text-sm text-slate-600">
                  <p className="flex items-start gap-2"><CalendarDays className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
                    <span>{formatServiceDate(service.serviceDate)} · {formatStartTime(service.startTime)}</span></p>
                  {showBranch && <p className="flex items-start gap-2"><MapPin className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
                    <span>{service.branch?.name ?? "Unknown branch"}</span></p>}
                </div>
                {canManageAttendance && status !== "scheduled" &&
                  <div className="mt-auto flex flex-wrap items-center justify-between gap-x-3 border-t border-slate-100 pt-2">
                    {service.presentCount !== undefined && <span className="text-sm text-slate-600"><strong className="text-[#203264]">{service.presentCount.toLocaleString("en-PH")}</strong> present</span>}
                    <TableActionButton href={status === "ongoing" ? `/portal/services/${service.id}/attendance` : `/portal/services/${service.id}?tab=attendance`} preserveContext icon={<ClipboardCheck />}>
                      {status === "ongoing" && canRecordAttendance ? "Take attendance" : "View attendance"}
                    </TableActionButton>
                  </div>}
              </Card>;
            })}
          </div>}
          {matches.length > pageSize && <Pagination label={`${title} pagination`} page={page} pageSize={pageSize}
            total={matches.length} noun="services" onPageChange={next => setPages({ ...pages, [status]: next })} />}
        </> : <p className="text-sm text-slate-600">No {status} services.</p>;

        if (status !== "cancelled") return <div key={status} className="space-y-3">{content}</div>;

        return <details key={`${status}-${hasFilters}`} open={hasFilters || page > 1} className="group rounded-2xl border border-slate-200 bg-white">
          <summary className="flex min-h-12 cursor-pointer list-none items-center justify-between gap-3 rounded-2xl px-4 py-2 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-primary [&::-webkit-details-marker]:hidden">
            <span className="font-semibold text-[#203264]">{title}</span>
            <span className="flex items-center gap-3 text-sm tabular-nums text-slate-600">
              <span aria-label={`${matches.length} services`}>{matches.length.toLocaleString("en-PH")}</span>
              <ChevronDown className="size-4 transition-transform group-open:rotate-180 motion-reduce:transition-none" aria-hidden="true" />
            </span>
          </summary>
          <div className="space-y-3 px-4 pb-4 pt-1">{content}</div>
        </details>;
      })}
    </div>
  </div>;
}

function ServiceCreator({ service, creators, label }: {
  service: ServiceRecord;
  creators?: Promise<Record<string, string>>;
  label: "Scheduled by" | "Created by";
}) {
  const name = creators ? use(creators)[service.id] : service.createdByName;
  return <Tooltip label="Service creator" content={name ? `${label} ${name}` : "Creator not recorded"}>
    <span aria-hidden="true" className="inline-flex">
      {name ? <MemberAvatar name={name} status={undefined} showStatus={false} className="size-6 text-[10px]" />
        : <span className="inline-flex size-6 items-center justify-center rounded-full border border-dashed border-slate-300 bg-slate-50 text-slate-500">
          <UserRound className="size-3.5" />
        </span>}
    </span>
  </Tooltip>;
}
