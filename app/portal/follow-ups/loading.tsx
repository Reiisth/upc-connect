import { BranchCard } from "@/components/ui/branch-card";
import { PageContainer } from "@/components/ui/page-container";
import { Skeleton } from "@/components/ui/skeleton";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { TableToolbar } from "@/components/ui/table-toolbar";

const rows = [0, 1, 2];
const columns = ["Member", "Follow-up Date", "Method", "Outcome", "Followed Up By", "Next Follow-up"];

export default function Loading() {
  return <PageContainer>
    <div aria-hidden="true" className="space-y-4">
      <BranchCard range={{ controls: null }} context={<div className="flex items-center gap-3 sm:gap-4">
        <Skeleton className="size-7 shrink-0 sm:size-8 lg:size-9" />
        <Skeleton className="h-8 w-44 sm:h-9 lg:h-10" />
      </div>} />
      <TableToolbar actions={<Skeleton className="h-9 w-36 rounded-2xl" />}>
        <Skeleton className="h-9 min-w-0 flex-1 rounded-2xl sm:w-72 sm:flex-none" />
        <Skeleton className="h-9 w-20 shrink-0 rounded-2xl" />
        <Skeleton className="h-9 w-16 shrink-0 rounded-2xl sm:hidden" />
      </TableToolbar>
      <div className="flex gap-2 overflow-hidden">
        {["Due and Overdue", "Upcoming Follow-ups", "History"].map(group => <Skeleton key={group} className="h-9 w-36 shrink-0 rounded-xl" />)}
      </div>
      <div className="space-y-3">
      <div className="hidden sm:block">
        <Table stickyColumn={0} className="min-w-[920px]">
          <TableHeader><TableRow>
            {columns.map(column => <TableHead key={column}><Skeleton className="h-4 w-20" /></TableHead>)}
            <TableHead data-actions-column />
          </TableRow></TableHeader>
          <TableBody>{rows.map(row => <TableRow key={row}>
            <TableCell className="min-w-48"><div className="flex items-center gap-3">
              <Skeleton className="size-10 shrink-0 rounded-full" />
              <div className="space-y-1"><Skeleton className="h-5 w-28" /><Skeleton className="h-4 w-20" /></div>
            </div></TableCell>
            {columns.slice(1).map(column => <TableCell key={column}><Skeleton className={column === "Outcome" ? "h-5 w-24 rounded-full" : "h-4 w-20"} /></TableCell>)}
            <TableCell className="w-12 px-2"><Skeleton className="ml-auto size-8 rounded-xl" /></TableCell>
          </TableRow>)}</TableBody>
        </Table>
      </div>
      <div className="space-y-3 sm:hidden">{rows.map(row => <div key={row} className="flex min-h-16 items-center gap-2.5 rounded-3xl border border-slate-200 bg-white p-3">
        <Skeleton className="size-10 shrink-0 rounded-full" />
        <div className="min-w-0 flex-1 space-y-1"><Skeleton className="h-4 w-28 max-w-full" /><Skeleton className="h-3 w-36 max-w-full" /></div>
        <div className="space-y-2"><Skeleton className="h-5 w-20 rounded-full" /><Skeleton className="ml-auto size-3" /></div>
      </div>)}</div>
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <Skeleton className="h-4 w-40" />
        <div className="flex items-center justify-between gap-2">
          <Skeleton className="h-9 w-16 rounded-2xl sm:w-20" /><Skeleton className="h-3 w-14" /><Skeleton className="h-9 w-16 rounded-2xl sm:w-20" />
        </div>
      </div>
      </div>
    </div>
    <span role="status" className="sr-only">Loading follow-ups</span>
  </PageContainer>;
}
