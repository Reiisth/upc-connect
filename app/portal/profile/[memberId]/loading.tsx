import { Card } from "@/components/ui/card";
import { PageContainer } from "@/components/ui/page-container";
import { Skeleton } from "@/components/ui/skeleton";

export default function Loading() {
  return <PageContainer>
    <div role="status" aria-label="Loading member profile" aria-busy="true" data-page-loading="true"
      className="mx-auto flex w-full max-w-[420px] flex-col items-center gap-3">
      <Skeleton aria-hidden="true" className="h-9 w-32 rounded-xl" />
      <Card aria-hidden="true" className="flex min-h-64 w-full flex-col items-center justify-center gap-3 p-5">
        <Skeleton className="size-16 rounded-full" /><Skeleton className="h-6 w-40" /><Skeleton className="h-4 w-32" />
      </Card>
      <Skeleton aria-hidden="true" className="h-9 w-28 rounded-2xl" />
    </div>
  </PageContainer>;
}
