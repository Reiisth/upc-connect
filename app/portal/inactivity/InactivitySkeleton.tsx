"use client";

import { usePortalBranch } from "@/components/portal-branch-context";
import { BranchCard } from "@/components/ui/branch-card";
import { ListMetricCard } from "@/components/ui/list-metric-card";
import { PageContainer } from "@/components/ui/page-container";
import { Skeleton } from "@/components/ui/skeleton";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { TableToolbar } from "@/components/ui/table-toolbar";

const rows = Array.from({ length: 10 }, (_, index) => index);
const columns = ["Member", "Absent Weeks", "Last Attendance", "Recent Rate"];
const inlineSkeleton = "block animate-pulse rounded-lg bg-slate-200 motion-reduce:animate-none";

export default function InactivitySkeleton() {
  const showBranch = !usePortalBranch().branchId;
  return <PageContainer>
    <div aria-hidden="true">
      <BranchCard context={<div className="flex items-center gap-3 sm:gap-4">
        <Skeleton className="size-7 shrink-0 sm:size-8 lg:size-9" />
        <Skeleton className="h-8 w-44 max-w-full sm:h-9 lg:h-10" />
      </div>} />
    </div>
    <div aria-hidden="true" className="space-y-4">
      <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
        {["Total Monitored", "Monitoring", "Needs Follow-up", "Unknown"].map((label, index) => (
          <ListMetricCard key={label} featured={index === 0}
            label={<span className={`${inlineSkeleton} mt-0.5 h-3 w-24 max-w-full sm:h-4`} />}
            icon={<Skeleton className="size-4 sm:size-5" />}
            value={<span className={`${inlineSkeleton} h-[1.25em] w-14 sm:w-20`} />} />
        ))}
      </div>
      <TableToolbar>
        <Skeleton className="h-9 min-w-0 flex-1 rounded-2xl sm:w-72 sm:flex-none" />
        <Skeleton className="h-9 w-20 shrink-0 rounded-2xl sm:w-24" />
        <Skeleton className="h-9 w-16 shrink-0 rounded-2xl sm:hidden" />
      </TableToolbar>
      <div className="space-y-4">
        <div className="flex h-7 items-center gap-3"><Skeleton className="h-5 w-52 max-w-[75%]" /><Skeleton className="h-4 w-7" /></div>
        <div className="hidden sm:block">
          <Table className="min-w-[700px]">
            <TableHeader><TableRow>
              {columns.map(column => <TableHead key={column}><Skeleton className="h-4 w-24" /></TableHead>)}
              <TableHead data-actions-column><span className="sr-only">Row actions</span></TableHead>
            </TableRow></TableHeader>
            <TableBody>{rows.map(row => <TableRow key={row}>
              <TableCell><div className="flex items-center gap-3">
                <Skeleton className="size-10 shrink-0 rounded-full" />
                <div className="space-y-1"><Skeleton className="h-5 w-32" />{showBranch && <Skeleton className="h-4 w-24" />}</div>
              </div></TableCell>
              <TableCell><Skeleton className="h-4 w-20" /></TableCell>
              <TableCell><Skeleton className="h-4 w-24" /></TableCell>
              <TableCell><Skeleton className="h-4 w-24" /></TableCell>
              <TableCell className="w-12 px-2 py-2"><Skeleton className="ml-auto size-8 rounded-xl" /></TableCell>
            </TableRow>)}</TableBody>
          </Table>
        </div>
        <div className="space-y-3 sm:hidden">
          {rows.map(row => <div key={row} className="flex min-h-16 items-center gap-2.5 rounded-3xl border border-slate-200 bg-white p-3">
            <Skeleton className="size-10 shrink-0 rounded-full" />
            <div className="min-w-0 flex-1 space-y-1">
              <Skeleton className="h-4 w-28 max-w-full" />
              <Skeleton className="h-3 w-36 max-w-full" />
              {showBranch && <Skeleton className="h-3 w-20 max-w-full" />}
            </div>
            <div className="flex shrink-0 flex-col items-end gap-1">
              <Skeleton className="h-3 w-16" /><Skeleton className="h-6 w-9" /><Skeleton className="size-3" />
            </div>
          </div>)}
        </div>
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between sm:gap-3">
          <Skeleton className="my-0.5 h-3 w-44 sm:h-4" />
          <div className="flex items-center justify-between gap-2 sm:justify-start">
            <Skeleton className="h-9 w-16 rounded-2xl sm:h-8 sm:w-20" /><Skeleton className="h-3 w-14" /><Skeleton className="h-9 w-16 rounded-2xl sm:h-8 sm:w-20" />
          </div>
        </div>
      </div>
      <div className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white p-4">
        <Skeleton className="my-0.5 h-5 w-40 max-w-full" /><Skeleton className="size-4 shrink-0" />
      </div>
    </div>
    <div role="status" className="sr-only">Loading inactivity monitoring</div>
  </PageContainer>;
}
