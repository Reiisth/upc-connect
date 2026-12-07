import { Card, standardCardPadding } from "@/components/ui/card";
import { PageContainer } from "@/components/ui/page-container";
import { Skeleton } from "@/components/ui/skeleton";

export default function Loading() {
  return <PageContainer>
    <div role="status" aria-label="Loading profiles" aria-busy="true" data-page-loading="true">
      <div aria-hidden="true" className="grid grid-cols-2 gap-3 sm:gap-4 md:grid-cols-3 lg:grid-cols-4">
        {[0, 1, 2, 3].map(index => <Card key={index} className={`flex min-h-[150px] flex-col items-center justify-center gap-2 ${standardCardPadding}`}>
          <Skeleton className="size-14 rounded-full sm:size-16" />
          <Skeleton className="mt-1 h-5 w-24 max-w-full" />
          <Skeleton className="h-6 w-20 rounded-full" />
        </Card>)}
      </div>
    </div>
  </PageContainer>;
}
