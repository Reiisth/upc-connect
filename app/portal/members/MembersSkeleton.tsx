import { BranchCard } from "@/components/ui/branch-card";
import { ListMetricCard } from "@/components/ui/list-metric-card";
import { PageContainer } from "@/components/ui/page-container";
import { TableToolbar } from "@/components/ui/table-toolbar";
import { cn } from "@/lib/utils";
import { MEMBER_PAGE_SIZE } from "./list-filters";

const rows = Array.from({ length: MEMBER_PAGE_SIZE }, (_, index) => index);
const labelWidths = ["w-24", "w-24", "w-20", "w-20"];
const headings = ["w-14", "w-28", "w-28", "w-16"];

function Placeholder({ className }: { className: string }) {
  return <span className={cn("inline-block max-w-full rounded-lg bg-slate-200 align-middle motion-safe:animate-pulse", className)} />;
}

export function MembersSkeleton() {
  return <>
    <p role="status" className="sr-only">Loading members…</p>
    <div aria-hidden="true" inert>
      <PageContainer>
        <BranchCard context={
          <div className="flex h-[1.875rem] items-center gap-3 sm:h-[2.25rem] sm:gap-4 lg:h-[2.5rem]">
            <Placeholder className="size-7 shrink-0 sm:size-8 lg:size-9" />
            <Placeholder className="h-6 w-40 sm:h-7 sm:w-48 lg:h-8 lg:w-56" />
          </div>
        } />
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          {labelWidths.map((width, index) => (
            <ListMetricCard key={index} featured={index === 0}
              label={<Placeholder className={cn("h-3 sm:h-3.5", width)} />}
              icon={<Placeholder className="block size-4 sm:size-5" />}
              value={<Placeholder className="h-7 w-12 sm:h-10 sm:w-20" />} />
          ))}
        </div>
        <TableToolbar compact actions={<Placeholder className="h-9 w-28 rounded-2xl sm:h-11 sm:w-32 md:h-9" />}>
          <Placeholder className="h-9 min-w-0 flex-1 rounded-2xl sm:h-11 sm:w-72 sm:flex-[0_1_18rem] md:h-9" />
          <Placeholder className="h-9 w-[4.5rem] shrink-0 rounded-2xl sm:w-24" />
          <Placeholder className="h-9 w-16 shrink-0 rounded-2xl sm:hidden" />
        </TableToolbar>
        <div className="min-h-40 space-y-4">
          <div className="mt-6">
            <div className="space-y-2 sm:hidden">
              {rows.map(index => (
                <div key={index} className="rounded-3xl border border-slate-200 bg-white shadow-sm">
                  <div className="flex min-h-20 items-center gap-3 p-3">
                    <Placeholder className="size-10 shrink-0 rounded-full" />
                    <div className="min-w-0 flex-1">
                      <Placeholder className={cn("block h-3.5", index % 2 ? "w-32" : "w-40")} />
                      <div className="mt-1 flex items-center gap-2">
                        <Placeholder className="h-3 w-20" />
                        <Placeholder className="h-5 w-16 shrink-0 rounded-full" />
                      </div>
                    </div>
                    <div className="flex shrink-0 flex-col items-center gap-2">
                      <Placeholder className="size-4 rounded-full" />
                      <Placeholder className="size-3" />
                    </div>
                  </div>
                </div>
              ))}
            </div>
            <div className="portal-table-shell hidden max-h-[min(70vh,44rem)] overflow-hidden rounded-2xl border border-slate-200 bg-white sm:block">
              <table className="portal-table w-full min-w-[850px] table-fixed text-sm">
                <colgroup><col className="w-[32%]" /><col className="w-[18%]" /><col className="w-[18%]" /><col className="w-[32%]" /></colgroup>
                <thead className="bg-slate-50">
                  <tr>{headings.map((width, index) => <th key={index} className="px-4 py-2 text-left text-xs"><Placeholder className={cn("h-3", width)} /></th>)}</tr>
                </thead>
                <tbody>
                  {rows.map(index => <tr key={index}>
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-3">
                        <Placeholder className="size-10 shrink-0 rounded-full" />
                        <div className="min-w-0">
                          <Placeholder className={cn("block h-3.5", index % 2 ? "w-32" : "w-40")} />
                          <Placeholder className="mt-1 block h-3 w-24" />
                        </div>
                      </div>
                    </td>
                    <td className="px-4 py-3"><Placeholder className="h-6 w-24 rounded-full" /></td>
                    <td className="px-4 py-3"><Placeholder className="h-6 w-24 rounded-full" /></td>
                    <td className="px-4 py-3"><div className="flex gap-4"><Placeholder className="h-4 w-24" /><Placeholder className="h-4 w-24" /></div></td>
                  </tr>)}
                </tbody>
              </table>
            </div>
          </div>
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between sm:gap-3">
            <Placeholder className="h-4 w-40 sm:h-5" />
            <div className="flex items-center justify-between gap-2 sm:justify-start">
              <Placeholder className="h-9 w-16 rounded-2xl sm:h-11 sm:w-20 md:h-8" />
              <Placeholder className="h-4 w-16 sm:h-5" />
              <Placeholder className="h-9 w-16 rounded-2xl sm:h-11 sm:w-20 md:h-8" />
            </div>
          </div>
        </div>
      </PageContainer>
    </div>
  </>;
}
