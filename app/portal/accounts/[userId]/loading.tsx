import { BranchCard } from "@/components/ui/branch-card";
import { Card, CardContent, CardTitle, standardCardPadding } from "@/components/ui/card";
import { PageContainer } from "@/components/ui/page-container";
import { Skeleton } from "@/components/ui/skeleton";

export default function Loading() {
  return (
    <PageContainer className="max-w-4xl">
      <div aria-hidden="true" className="space-y-4 sm:space-y-5">
        <BranchCard context={
            <div className="flex min-w-0 items-center gap-3 sm:gap-4">
              <Skeleton className="size-7 shrink-0 sm:size-8 lg:size-9" />
              <Skeleton className="h-5 w-44 max-w-full sm:h-6 sm:w-56" />
            </div>
        } actions={<Skeleton className="h-9 w-28 rounded-2xl" />} />
        <Card>
          <CardContent className={standardCardPadding}>
            <CardTitle className="flex h-[33px] items-center gap-2 border-b border-slate-200 pb-2">
              <Skeleton className="size-4" />
              <Skeleton className="h-4 w-40" />
            </CardTitle>
            <div className="divide-y divide-slate-100">
              {[0, 1].map(row => (
                <div key={row} className="flex items-center justify-between gap-3 py-3">
                  <div className="flex min-w-0 items-center gap-3">
                    <Skeleton className="size-10 shrink-0 rounded-full" />
                    <div className="min-w-0 space-y-1.5">
                      <Skeleton className="h-5 w-28 max-w-full" />
                      <div className="flex flex-wrap gap-1.5">
                        <Skeleton className="h-6 w-16 rounded-full" />
                        <Skeleton className="h-6 w-16 rounded-full" />
                      </div>
                    </div>
                  </div>
                  <Skeleton className="h-4 w-16 shrink-0" />
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      </div>
      <span role="status" className="sr-only">Loading account details</span>
    </PageContainer>
  );
}
