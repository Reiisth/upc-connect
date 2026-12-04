import { Card, standardCardPadding } from "@/components/ui/card";
import { PageContainer } from "@/components/ui/page-container";
import { Skeleton } from "@/components/ui/skeleton";
import { ServicesSkeletonHeader } from "./ServicesSkeletonHeader";

export default function Loading() {
  return <PageContainer>
    <div role="status" aria-label="Loading services" aria-busy="true" data-page-loading="true">
      <div aria-hidden="true" className="space-y-4">
        <ServicesSkeletonHeader />
        <div className="flex flex-wrap gap-2">
          <Skeleton className="h-9 w-52 max-w-full" /><Skeleton className="h-9 w-16" /><Skeleton className="h-9 w-14" />
        </div>
        <div className="ui-tab-list flex gap-2 overflow-hidden">
          <Skeleton className="h-9 w-28 shrink-0" /><Skeleton className="h-9 w-32 shrink-0" /><Skeleton className="h-9 w-32 shrink-0" />
        </div>
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          <Card className={`space-y-3 ${standardCardPadding}`}>
            <Skeleton className="h-6 w-20 rounded-full" /><Skeleton className="h-5 w-40 max-w-full" />
            <Skeleton className="h-4 w-32" /><Skeleton className="h-4 w-44 max-w-full" />
          </Card>
        </div>
      </div>
    </div>
  </PageContainer>;
}
