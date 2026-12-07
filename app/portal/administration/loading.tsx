import { AdministrationMetricSkeleton } from "./AdministrationMetricSkeleton";
import { Card, CardContent, standardCardPadding } from "@/components/ui/card";
import { PageContainer } from "@/components/ui/page-container";
import { Skeleton } from "@/components/ui/skeleton";

export default function Loading() {
  return (
    <PageContainer>
      <AdministrationMetricSkeleton />
      <div aria-hidden="true" className="space-y-6">
        {[3, 3, 2].map((count, group) => (
          <div key={group} className="space-y-3">
            <Skeleton className="h-6 w-32" />
            <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
              {Array.from({ length: count }, (_, index) => (
                <Card key={index}>
                  <CardContent className={`flex items-start gap-3 ${standardCardPadding}`}>
                    <Skeleton className="mt-0.5 size-5 shrink-0" />
                    <div className="min-w-0 flex-1 space-y-1">
                      <Skeleton className="h-[22px] w-32 max-w-full" />
                      <Skeleton className="h-[23px] w-52 max-w-full" />
                    </div>
                    <Skeleton className="mt-0.5 size-4 shrink-0" />
                  </CardContent>
                </Card>
              ))}
            </div>
          </div>
        ))}
      </div>
      <span role="status" className="sr-only">Loading Administration</span>
    </PageContainer>
  );
}
