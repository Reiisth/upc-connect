import { BranchCard } from "@/components/ui/branch-card";
import { Card, CardContent, CardTitle, standardCardPadding } from "@/components/ui/card";
import { PageContainer } from "@/components/ui/page-container";
import { Skeleton } from "@/components/ui/skeleton";

export default function Loading() {
  return (
    <PageContainer className="max-w-4xl">
      <div aria-hidden="true" className="space-y-4 sm:space-y-5">
        <BranchCard context={
            <div className="flex items-start justify-between gap-3">
              <div className="flex min-w-0 items-center gap-3 sm:gap-4">
                <Skeleton className="size-14 shrink-0 rounded-full sm:size-16" />
                <div className="min-w-0 space-y-1.5">
                  <Skeleton className="h-6 w-36 max-w-full sm:w-48" />
                  <Skeleton className="h-4 w-40 max-w-full sm:w-52" />
                </div>
              </div>
              <Skeleton className="h-6 w-14 shrink-0 rounded-full" />
            </div>
        } actions={<Skeleton className="h-9 w-36 rounded-2xl sm:h-11 md:h-9" />} />
        <Card>
          <CardContent className={`space-y-4 ${standardCardPadding}`}>
            <HeadingSkeleton />
            <div className="grid gap-x-5 gap-y-4 sm:grid-cols-2">
              {Array.from({ length: 5 }, (_, index) => (
                <div key={index} className={index === 0 ? "space-y-2 sm:col-span-2" : "space-y-2"}>
                  <Skeleton className="h-3 w-20" />
                  <Skeleton className="h-4 w-36 max-w-full" />
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
        {[true, false].map(roles => (
          <Card key={String(roles)}>
            <CardContent className={`space-y-4 ${standardCardPadding}`}>
              <HeadingSkeleton />
              <div className="space-y-2">
                <Skeleton className="h-3 w-24" />
                <Skeleton className="h-6 w-24 rounded-full" />
              </div>
              <div className={roles ? "grid gap-3 sm:grid-cols-2" : "grid gap-3"}>
                {[0, 1].map(index => (
                  <div key={index} className="flex items-center justify-between gap-3 rounded-2xl border border-slate-200 p-3">
                    <div className="flex items-center gap-3">
                      <Skeleton className="size-4" />
                      <Skeleton className="h-4 w-24" />
                    </div>
                    <Skeleton className="h-6 w-16 rounded-full" />
                  </div>
                ))}
              </div>
              <div className="flex justify-end border-t border-slate-200 pt-4">
                <Skeleton className="h-9 w-36 rounded-2xl sm:h-11 md:h-9" />
              </div>
            </CardContent>
          </Card>
        ))}
      </div>
      <span role="status" className="sr-only">Loading staff account details</span>
    </PageContainer>
  );
}

function HeadingSkeleton() {
  return (
    <CardTitle className="flex h-[33px] items-center gap-2 border-b border-slate-200 pb-2">
      <Skeleton className="size-4" />
      <Skeleton className="h-4 w-32" />
    </CardTitle>
  );
}
