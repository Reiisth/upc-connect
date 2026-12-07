"use client";

import type { ReactNode } from "react";
import { usePortalBranch } from "@/components/portal-branch-context";
import { BranchCard } from "@/components/ui/branch-card";
import { ListMetricCard } from "@/components/ui/list-metric-card";
import { PageContainer } from "@/components/ui/page-container";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { TableToolbar } from "@/components/ui/table-toolbar";
import { cn } from "@/lib/utils";

function Placeholder({ className }: { className: string }) {
  return <span className={cn("inline-block max-w-full rounded-lg bg-slate-200 align-middle motion-safe:animate-pulse", className)} />;
}

export function RecordsListSkeleton({
  label, metricLabels, columns, pageSize, tableWidth, actionWidth, memberAvatar = false,
  showBranchCard = true, mobileCards = true, featuredFullWidth = true, showPagination = true, afterMetrics, showNote = false, showRowEnd = true, mobileMetaClassName = "h-4 w-16",
}: {
  label: string;
  metricLabels: readonly string[];
  columns: readonly { label: string; heading: string; cell: string }[];
  pageSize: number;
  tableWidth: string;
  actionWidth?: string;
  memberAvatar?: boolean;
  showBranchCard?: boolean;
  mobileCards?: boolean;
  featuredFullWidth?: boolean;
  showPagination?: boolean;
  afterMetrics?: ReactNode;
  showNote?: boolean;
  showRowEnd?: boolean;
  mobileMetaClassName?: string;
}) {
  const { branchId } = usePortalBranch();
  const visibleColumns = columns.filter(column => !branchId || column.label !== "Branch");

  return (
    <PageContainer>
      <div className="space-y-4" aria-hidden="true" inert>
        {showBranchCard && <BranchCard context={
          <div className="grid gap-3 lg:grid-cols-[minmax(0,1fr)_auto]">
            <div className="flex items-center gap-3 sm:gap-4">
              <Placeholder className="size-7 shrink-0 sm:size-8 lg:size-9" />
              <Placeholder className="h-8 w-44 sm:h-9 lg:h-[45px]" />
            </div>
            <div className="flex items-center justify-between gap-3">
              <Placeholder className="h-4 w-44" />
              <Placeholder className="h-11 w-28 rounded-2xl md:h-9" />
            </div>
          </div>
        } />}
        {metricLabels.length > 0 && <div className={cn("grid grid-cols-2 gap-3", metricLabels.length > 2 && "lg:grid-cols-3")}>
          {metricLabels.map((width, index) => (
            <ListMetricCard key={index} featured={index === 0}
              icon={<Placeholder className="block size-4 sm:size-5" />}
              className={featuredFullWidth && index === 0 ? "col-span-2 lg:col-span-1" : undefined}
              label={<Placeholder className={cn("h-3 sm:h-3.5", width)} />}
              value={<Placeholder className="h-7 w-20 sm:h-10 sm:w-28" />}>
              <div className="mt-2 flex h-5 items-center gap-1.5">
                <Placeholder className="size-4" />
                <Placeholder className="h-3 w-20" />
              </div>
            </ListMetricCard>
          ))}
        </div>}
        {afterMetrics}
        {showNote && <Placeholder className="block h-3 w-80" />}
        <TableToolbar actions={actionWidth && <Placeholder className={cn("h-9 rounded-2xl sm:h-11 md:h-9", actionWidth)} />}>
          <Placeholder className="h-9 min-w-0 flex-1 rounded-2xl sm:h-11 sm:w-72 sm:flex-[0_1_18rem] md:h-9" />
          <Placeholder className="h-9 w-[4.5rem] shrink-0 rounded-2xl sm:w-24" />
          <Placeholder className="h-9 w-16 shrink-0 rounded-2xl sm:hidden" />
        </TableToolbar>
        {mobileCards && <div className="space-y-2 sm:hidden">
          {Array.from({ length: pageSize }, (_, index) => (
            <div key={index} className="flex min-h-16 items-center gap-2.5 rounded-3xl border border-slate-200 bg-white p-3">
              {memberAvatar && <Placeholder className="size-10 shrink-0 rounded-full" />}
              <div className="min-w-0 flex-1">
                <Placeholder className="block h-4 w-32" />
                <Placeholder className={branchId ? "mt-1 block h-3 w-20" : "mt-1 block h-3 w-36"} />
              </div>
              <div className="flex shrink-0 flex-col items-end gap-2">
                <Placeholder className={mobileMetaClassName} />
                <Placeholder className="size-3" />
              </div>
            </div>
          ))}
        </div>}
        <div className={mobileCards ? "hidden sm:block" : undefined}>
          <Table serverSorted stickyColumn={1} className={tableWidth}>
            <TableHeader>
              <TableRow>
                {visibleColumns.map(column => (
                  <TableHead key={column.label} className={column.label === "Amount" ? "text-right" : undefined}>
                    <span className="inline-flex h-8 items-center"><Placeholder className={cn("h-3", column.heading)} /></span>
                  </TableHead>
                ))}
                {showRowEnd && <><TableHead className="w-12 px-2" /><TableHead data-actions-column /></>}
              </TableRow>
            </TableHeader>
            <TableBody>
              {Array.from({ length: pageSize }, (_, index) => (
                <TableRow key={index}>
                  {visibleColumns.map(column => (
                    <TableCell key={column.label} data-label={column.label} className={column.label === "Amount" ? "text-right" : undefined}>
                      <Placeholder className={cn("h-4", column.cell)} />
                    </TableCell>
                  ))}
                  {showRowEnd && <><TableCell className="w-12 px-2"><Placeholder className="size-6 rounded-full" /></TableCell><TableCell className="w-12 px-2"><Placeholder className="size-8 rounded-full" /></TableCell></>}
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
        {showPagination && <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between sm:gap-3">
          <Placeholder className="h-4 w-44" />
          <div className="flex items-center justify-between gap-2 sm:justify-start">
            <Placeholder className="h-9 w-16 rounded-2xl sm:w-20 md:h-8" />
            <Placeholder className="h-4 w-16" />
            <Placeholder className="h-9 w-16 rounded-2xl sm:w-20 md:h-8" />
          </div>
        </div>}
      </div>
      <span role="status" className="sr-only">Loading {label}</span>
    </PageContainer>
  );
}
