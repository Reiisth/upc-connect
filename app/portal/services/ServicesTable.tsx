"use client";
import { ListMetricCard } from "@/components/ui/list-metric-card";

import { useTableSort } from "@/components/ui/use-table-sort";
import { TableSortMenu } from "@/components/ui/table-sort-menu";
import type { ReactNode } from "react";
import { BranchCard } from "@/components/ui/branch-card";
import { useRecordDateRange } from "@/components/ui/record-date-range";
import { TableFilters } from "@/components/ui/table-filters";

import { PageBranchFilter, usePageBranchFilter } from "@/components/ui/page-branch-filter";
import { useListState } from "@/lib/use-list-state";

import { Pagination } from "@/components/ui/pagination";

import { SearchInput, TableToolbar } from "@/components/ui/table-toolbar";

import Link from "@/components/ui/intent-link";
import ServiceLifecycleActions from "./ServiceLifecycleActions";
import ServiceStatusIcon from "./ServiceStatusIcon";

import { serviceTimestamp } from "@/lib/manila-time";
import { formatServiceDate, formatStartTime } from "@/lib/service-formatting";

import { CalendarDays, CheckCircle2, Clock3, ExternalLink, SearchX } from "lucide-react";
import { useMemo } from "react";

import { EmptyState } from "@/components/ui/empty-state";


import { ClearFiltersButton } from "@/components/ui/clear-filters-button";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { TableColumnFilter } from "@/components/ui/table-column-filter";

import {
  formatServiceStatus,
  formatServiceType,
  SERVICE_STATUSES,
  type ServiceTypeOption,
  type ServiceBranch,
  type ServiceRecord,
} from "./types";

type ServicesTableProps = {
  services: ServiceRecord[];
  serviceTypes: ServiceTypeOption[];
  serviceTypeNames: Record<string, string>;
  branches: ServiceBranch[];
  canEdit: boolean;
  canManageAttendance: boolean;
};

export default function ServicesTable({
  services,
  serviceTypes,
  serviceTypeNames,
  branches,
  canEdit,
  actions,
  introduction,
}: ServicesTableProps & { actions?: ReactNode; introduction?: ReactNode }) {
  const [page, setPage] = useListState("page", 1);
  const [sortBy] = useListState("sortBy", "schedule");
  const [search, setSearch] = useListState("search", "");
  const { branch: branchFilter, localBranch, setBranch, showBranch } = usePageBranchFilter(branches);
  const [typeFilter, setTypeFilter] = useListState("typeFilter", "all");
  const [statusFilter, setStatusFilter] = useListState("statusFilter", "all");

  const dates = useRecordDateRange("serviceRange", () => setPage(1));

  const filteredServices = useMemo(() => {
    const normalizedSearch = search.trim().toLowerCase();

    return [...services]
      .filter((service) => {
        const matchesSearch =
          !normalizedSearch ||
          service.name.toLowerCase().includes(normalizedSearch);

        const matchesBranch =
          branchFilter === "all" ||
          service.churchBranchId === branchFilter;

        const matchesType =
          typeFilter === "all" ||
          service.serviceType === typeFilter;

        const matchesStatus =
          statusFilter === "all" ||
          service.status === statusFilter;

        return (
          (!dates.range.from || service.serviceDate >= dates.range.from) &&
          (!dates.range.to || service.serviceDate <= dates.range.to) &&
          Boolean(matchesSearch) &&
          matchesBranch &&
          matchesType &&
          matchesStatus
        );
      })
      .sort((a, b) => {
        if (sortBy === "name_asc" || sortBy === "name_desc") return (sortBy === "name_desc" ? -1 : 1) * a.name.localeCompare(b.name) || a.id.localeCompare(b.id);
        if (sortBy === "schedule") return compareServices(a, b) || a.id.localeCompare(b.id);
        return (sortBy === "oldest" ? 1 : -1) * (getServiceTimestamp(a) - getServiceTimestamp(b)) || a.id.localeCompare(b.id);
      });
  }, [services, search, branchFilter, typeFilter, statusFilter, sortBy, dates.range.from, dates.range.to]);

  const pageSize = 10;
  const totalPages = Math.max(1, Math.ceil(filteredServices.length / pageSize));
  const currentPage = Math.min(page, totalPages);
  const paginatedServices = filteredServices;

  const hasFilters = localBranch !== "all" ||
    dates.active || search.trim() !== "" ||

    typeFilter !== "all" ||
    statusFilter !== "all";

  function clearFilters() {
    setBranch("all");
    dates.clear();
    setPage(1);
    setSearch("");
    setTypeFilter("all");
    setStatusFilter("all");
  }

  const columnLabels = ["Service","Type"];
  const tableSort = useTableSort(columnLabels, () => setPage(1));
  return (
    <div className="space-y-4">
      <BranchCard range={{...dates.range,controls:dates.controls}} />
      {introduction}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
        <ServiceSummaryCard
          label="Visible Services"
          value={filteredServices.length}
          icon={<CalendarDays />}
        />

        <ServiceSummaryCard
          label="Scheduled"
          value={filteredServices.filter(service => service.status === "scheduled").length}
          icon={<Clock3 />}
          valueClassName="text-amber-700"
        />

        <ServiceSummaryCard
          label="Ongoing"
          value={filteredServices.filter(service => service.status === "ongoing").length}
          icon={<CheckCircle2 />}
          valueClassName="text-emerald-700"
        />
      </div>


      <TableToolbar actions={actions}>
        <SearchInput
            value={search}
            onChange={(event) => { setSearch(event.target.value); setPage(1); }}
            placeholder="Search by service name..."
            aria-label="Search services"
          />


      <TableFilters activeCount={Number(localBranch !== "all") + [statusFilter !== "all", typeFilter !== "all"].filter(Boolean).length}><PageBranchFilter branches={branches} value={localBranch} onChange={value => { setBranch(value); setPage(1); }} /><TableColumnFilter label="Service Status" value={statusFilter} onChange={(value) => { setStatusFilter(value); setPage(1); }} options={[{ value: "all", label: "All statuses" }, ...SERVICE_STATUSES.map((status) => ({ value: status, label: formatServiceStatus(status) }))]} />
<TableColumnFilter label="Service Type" value={typeFilter} onChange={(value) => { setTypeFilter(value); setPage(1); }} options={[{ value: "all", label: "All types" }, ...serviceTypes.map((type) => ({ value: type.key, label: type.name }))]} />
</TableFilters>
<TableSortMenu sort={tableSort.sort} onChange={tableSort.onChange} columns={columnLabels.filter(label => label !== "Actions")} label="Sort services" />
{hasFilters && <ClearFiltersButton onClick={clearFilters} />}
</TableToolbar>

      {services.length === 0 ? (
        <EmptyState
          icon={<SearchX className="h-5 w-5" />}
          title={
            hasFilters
              ? "No matching services"
              : "No services found"
          }
          description={
            hasFilters
              ? "No services match your current search or filters. Try adjusting them."
              : "Create a service to begin organizing branch schedules."
          }
        />
      ) : (
        <Table  pagination={{page:currentPage,pageSize}}  mobileCards className="min-w-[700px]" sort={tableSort.sort} onSortChange={tableSort.onChange} mobileLabels={columnLabels} mobileSortInToolbar>
          <TableHeader>
            <TableRow>
              <TableHead>Service</TableHead>
              <TableHead>Type</TableHead>
              {canEdit && <TableHead data-actions-column aria-label="Row actions" />}
            </TableRow>
          </TableHeader>

          <TableBody>
            {filteredServices.length === 0 ? (
              <TableRow><TableCell colSpan={canEdit ? 3 : 2}><p role="status" className="py-3 text-center text-sm text-slate-500">No services match the current filters.</p></TableCell></TableRow>
            ) : paginatedServices.map((service) => (
              <TableRow key={service.id} mobile={{title:service.name,subtitle:`${showBranch ? (service.branch?.name ?? "Unknown branch") + " | " : ""}${formatServiceDate(service.serviceDate)} ${formatStartTime(service.startTime)}`,meta:<ServiceStatusIcon status={service.status} />,href:`/portal/services/${service.id}`,linkLabel:"View Service"}}>
                <TableCell data-label="Service" data-sort-value={service.name}>
                  <div className="flex items-start gap-3">
                    <div className="min-w-0">
                      <div className="mb-2"><ServiceStatusIcon status={service.status} /></div>
                      <Link preserveContext href={`/portal/services/${service.id}`} className="inline-flex items-center gap-1.5 font-medium text-[#203264] hover:text-[#365FA6] hover:underline">{service.name}<ExternalLink className="h-3.5 w-3.5 shrink-0" aria-hidden="true" /></Link>

                      {showBranch && <p className="mt-1 text-xs text-slate-500">{service.branch?.name ?? "Unknown branch"}</p>}
                      <p className="mt-1 text-xs text-slate-500">{formatServiceDate(service.serviceDate)} · {formatStartTime(service.startTime)}</p>
                    </div>
                  </div>
                </TableCell>

                <TableCell data-label="Type">
                  {formatServiceType(service.serviceType, serviceTypeNames)}
                </TableCell>
                {canEdit && <TableCell data-label="Actions">
                  {(service.status === "scheduled" || service.status === "ongoing") && <ServiceLifecycleActions id={service.id} status={service.status} />}
                </TableCell>}

              </TableRow>
            ))}
          </TableBody>
        </Table>
      )}
      {filteredServices.length > 0 && (
        <Pagination label="Services pagination" page={currentPage} pageSize={10} total={filteredServices.length} noun="services" onPageChange={setPage} />
      )}
    </div>
  );
}

function compareServices(
  first: ServiceRecord,
  second: ServiceRecord,
) {
  const firstTime = getServiceTimestamp(first);
  const secondTime = getServiceTimestamp(second);
  const now = Date.now();
  const firstIsUpcoming = firstTime >= now;
  const secondIsUpcoming = secondTime >= now;

  if (firstIsUpcoming !== secondIsUpcoming) {
    return firstIsUpcoming ? -1 : 1;
  }

  return firstIsUpcoming
    ? firstTime - secondTime
    : secondTime - firstTime;
}

function getServiceTimestamp(service: ServiceRecord) {
  return serviceTimestamp(service.serviceDate, service.startTime);
}

function ServiceSummaryCard({
  label,
  value,
  icon,
}: {
  label: string;
  value: number;
  icon: React.ReactNode;
  valueClassName?: string;
}) { return <ListMetricCard label={label} value={value} icon={icon} featured={label === "Visible Services"} />; }
