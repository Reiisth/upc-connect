"use client";
import { useTableSort } from "@/components/ui/use-table-sort";
import { TableSortMenu } from "@/components/ui/table-sort-menu";
import type { ReactNode } from "react";
import { BranchCard } from "@/components/ui/branch-card";
import { TableFilters } from "@/components/ui/table-filters";

import { usePortalBranch } from "@/components/portal-branch-context";
import { useListState } from "@/lib/use-list-state";
import { SearchInput, TableToolbar } from "@/components/ui/table-toolbar";

import ServiceLifecycleActions from "../services/ServiceLifecycleActions";
import ServiceStatusIcon from "../services/ServiceStatusIcon";
import AttendanceMiniDashboard from "./AttendanceMiniDashboard";
import type { AttendanceDashboardData } from "@/lib/attendance-dashboard-model";

import { serviceTimestamp } from "@/lib/manila-time";

import {
  ExternalLink,
  SearchX,
} from "lucide-react";
import { useMemo } from "react";

import { EmptyState } from "@/components/ui/empty-state";
import { Input } from "@/components/ui/input";
import { ClearFiltersButton } from "@/components/ui/clear-filters-button";
import { StatusBadge } from "@/components/ui/status-badge";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import Link from "@/components/ui/intent-link";
import { TableColumnFilter } from "@/components/ui/table-column-filter";

import {
  formatServiceType,
  type ServiceTypeOption,
  type ServiceBranch,
  type ServiceRecord,
} from "../services/types";

type AttendanceServicesTableProps = {
  dashboard?: AttendanceDashboardData;
  canEditServices?: boolean;
  services: ServiceRecord[];
  branches: ServiceBranch[];
  serviceTypes: ServiceTypeOption[];
  serviceTypeNames: Record<string, string>;
};

export default function AttendanceServicesTable({
  dashboard,
  canEditServices = false,
  services,
  branches,
  serviceTypes,
  serviceTypeNames,
  actions,
  introduction,
}: AttendanceServicesTableProps & { actions?: ReactNode; introduction?: ReactNode }) {
  const [search, setSearch] = useListState("search", "");
  const branchFilter = usePortalBranch().branchId ?? "all";
  const [dateFilter, setDateFilter] = useListState("dateFilter", "");
  const [typeFilter, setTypeFilter] = useListState("typeFilter", "all");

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
        const matchesDate =
          !dateFilter || service.serviceDate === dateFilter;
        const matchesType =
          typeFilter === "all" || service.serviceType === typeFilter;

        return (
          Boolean(matchesSearch) &&
          matchesBranch &&
          matchesDate &&
          matchesType
        );
      })
      .sort(compareServices);
  }, [
    services,
    search,
    branchFilter,
    dateFilter,
    typeFilter,
  ]);

  const hasFilters =
    search.trim() !== "" ||

    dateFilter !== "" ||
    typeFilter !== "all";

  function clearFilters() {
    setSearch("");
    setDateFilter("");
    setTypeFilter("all");
  }

  const columnLabels = ["Service","Type"];
  const tableSort = useTableSort(columnLabels);
  return (
    <div className="space-y-4">
      {!dashboard && <BranchCard branches={branches} range={{from:dateFilter,to:dateFilter,label:"Service date",controls:(          <Input
            type="date"
            value={dateFilter}
            onChange={(event) => setDateFilter(event.target.value)}
            className="xl:w-40"
            aria-label="Filter attendance by service date"
            title="Filter service date"
          />)}} />
      }
      {!dashboard && introduction}
      {dashboard && <AttendanceMiniDashboard introduction={introduction} initial={dashboard} branches={branches} branchFilter={branchFilter} dateFilter={dateFilter} onDateChange={setDateFilter} search={search} serviceType={typeFilter} />}
      <TableToolbar actions={actions}>
        <SearchInput
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Search by service name..."
            aria-label="Search attendance services"
          />


      <TableFilters activeCount={Number(typeFilter !== "all")}><TableColumnFilter label="Service Type" value={typeFilter} onChange={setTypeFilter} options={[{ value: "all", label: "All types" }, ...serviceTypes.map((type) => ({ value: type.key, label: type.name }))]} />
<div className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:flex">




        </div></TableFilters>
<TableSortMenu sort={tableSort.sort} onChange={tableSort.onChange} columns={columnLabels.filter(label => label !== "Actions")} label="Sort attendance services" />
{hasFilters && <ClearFiltersButton onClick={clearFilters} />}
</TableToolbar>

      {(["ongoing","scheduled"] as const).map(group => <section key={group} className="space-y-3">
        <div className="flex flex-wrap items-center gap-3"><h2 className={`text-lg font-semibold ${group === "ongoing" ? "text-[#203264]" : "text-slate-600"}`}>{group === "ongoing" ? "Ongoing Services" : "Upcoming Services"}</h2><StatusBadge variant={group === "ongoing" ? "success" : "muted"}>{group === "ongoing" ? "Attendance Open" : "Preparation Only"}</StatusBadge></div>
        {!services.some(service => service.status === group) ? <EmptyState icon={<SearchX className="h-5 w-5" />} title={group === "ongoing" ? "No services are currently ongoing." : "No upcoming services."} description="No Services match this section and the current filters." /> : (
        <Table  mobileCards className="min-w-[500px]" sort={tableSort.sort} onSortChange={tableSort.onChange} mobileLabels={columnLabels} mobileSortInToolbar>
          <TableHeader>
            <TableRow>
              <TableHead>Service</TableHead>
              <TableHead>Type</TableHead>
            </TableRow>
          </TableHeader>

          <TableBody>
            {filteredServices.filter(service => service.status === group).length === 0 ? (
              <TableRow><TableCell colSpan={2}><p role="status" className="py-3 text-center text-sm text-slate-500">No services match the current filters.</p></TableCell></TableRow>
            ) : filteredServices.filter(service => service.status === group).map((service) => (
              <TableRow key={service.id} mobile={{title:service.name,subtitle:`${service.branch?.name ?? "Unknown branch"} | ${formatServiceDate(service.serviceDate)} ${formatStartTime(service.startTime)}`,meta:<ServiceStatusIcon status={service.status} />,href:`/portal/attendance/${service.id}`,linkLabel:"View Attendance",actions:canEditServices ? <ServiceLifecycleActions id={service.id} status={service.status} toolbar /> : null}}>
                <TableCell data-label="Service" data-sort-value={service.name}>
                  <div className="flex items-start gap-3">
                    <div className="min-w-0">
                      <div className="mb-2"><ServiceStatusIcon status={service.status} /></div>
                      <Link preserveContext href={`/portal/attendance/${service.id}`} className="inline-flex items-center gap-1.5 font-medium text-[#203264] transition hover:text-[#365FA6] hover:underline">
                        {service.name}<ExternalLink className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                      </Link>

                      <p className="mt-1 text-xs text-slate-500">{service.branch?.name ?? "Unknown branch"}</p>
                      <p className="mt-1 text-xs text-slate-500">{formatServiceDate(service.serviceDate)} · {formatStartTime(service.startTime)}</p>
                      {canEditServices && <div className="mt-2"><ServiceLifecycleActions id={service.id} status={service.status} /></div>}
                    </div>
                  </div>
                </TableCell>

                <TableCell data-label="Type">
                  {formatServiceType(service.serviceType, serviceTypeNames)}
                </TableCell>



              </TableRow>
            ))}
          </TableBody>
        </Table>
      )}</section>)}
    </div>
  );
}

function compareServices(
  first: ServiceRecord,
  second: ServiceRecord,
) {
  const firstTime = getServiceTimestamp(first);
  const secondTime = getServiceTimestamp(second);
  const firstIsUpcoming = first.status === "scheduled";
  const secondIsUpcoming = second.status === "scheduled";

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

function formatServiceDate(value: string) {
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

function formatStartTime(value: string | null) {
  if (!value) return "—";

  const [hour, minute] = value.split(":").map(Number);

  if (!Number.isFinite(hour) || !Number.isFinite(minute)) {
    return value;
  }

  return new Date(2000, 0, 1, hour, minute).toLocaleTimeString(
    "en-PH",
    {
      hour: "numeric",
      minute: "2-digit",
    },
  );
}
