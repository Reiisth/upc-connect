import { BranchCard } from "@/components/ui/branch-card";
import { Card, CardContent, standardCardPadding } from "@/components/ui/card";
import { PageContainer } from "@/components/ui/page-container";
import { Skeleton } from "@/components/ui/skeleton";

export default function Loading() {
  return <PageContainer>
    <div role="status" aria-label="Loading attendance recording" aria-busy="true" data-page-loading="true" className="space-y-4">
      <BranchCard context={<div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex min-w-0 items-center gap-3">
          <Skeleton className="size-8 shrink-0" />
          <div className="space-y-2"><Skeleton className="h-7 w-40 max-w-full sm:w-52" /><Skeleton className="h-4 w-32" /></div>
        </div>
        <Skeleton className="h-5 w-44 max-w-full" />
      </div>} />
      <div className="grid items-start gap-4 lg:grid-cols-2">
        <Card><CardContent className={`space-y-3 ${standardCardPadding}`}>
          <div className="flex items-center justify-between gap-2">
            <Skeleton className="h-5 w-36 max-w-full" /><Skeleton className="h-5 w-16 rounded-full" />
          </div>
          <Skeleton className="mx-auto aspect-square w-full max-w-md rounded-2xl lg:w-[min(100%,calc(100dvh-20rem))]" />
          <Skeleton className="h-9 w-full" />
        </CardContent></Card>
        <Card><CardContent className={`space-y-4 ${standardCardPadding}`}>
          <Skeleton className="h-24 w-full rounded-2xl" />
          {[0, 1, 2].map(row => <Skeleton key={row} className="h-5 w-40 max-w-full" />)}
        </CardContent></Card>
      </div>
    </div>
  </PageContainer>;
}
