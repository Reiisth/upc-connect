import { BranchCard } from "@/components/ui/branch-card";
import { PageContainer } from "@/components/ui/page-container";
import { Skeleton } from "@/components/ui/skeleton";
import { ServiceRecordsPanelSkeleton } from "./ServiceRecordsPanelSkeleton";

export default function Loading() {
  return <PageContainer>
    <div role="status" aria-label="Loading service details" aria-busy="true" data-page-loading="true" className="space-y-4">
      <BranchCard context={<div className="flex items-start justify-between gap-3">
        <div className="flex min-w-0 items-center gap-3 sm:gap-4">
          <Skeleton className="size-7 shrink-0 sm:size-8 lg:size-9" />
          <div className="min-w-0 flex-1 space-y-2">
            <Skeleton className="h-8 w-56 max-w-full sm:h-9 lg:h-10" />
            <div className="flex flex-wrap gap-3"><Skeleton className="h-4 w-24 max-w-full" /><Skeleton className="h-4 w-20 max-w-full" /></div>
          </div>
        </div>
        <Skeleton className="h-6 w-20 shrink-0 rounded-full" />
      </div>}>
        <div className="grid grid-cols-2 gap-x-4 gap-y-3 sm:grid-cols-4">
          {Array.from({ length: 4 }, (_, index) => <div key={index} className="space-y-1.5">
            <Skeleton className="h-4 w-24 max-w-full" /><Skeleton className="h-5 w-32 max-w-full" />
          </div>)}
        </div>
        <div className="mt-4 flex flex-wrap gap-2 border-t border-[#E5EEFC] pt-3"><Skeleton className="h-9 w-36 rounded-2xl" /><Skeleton className="h-9 w-24 rounded-2xl" /></div>
      </BranchCard>
      <div className="grid min-w-0 gap-1.5">
        <div className="ui-tab-list flex gap-1">
          <Skeleton className="h-8 w-24" /><Skeleton className="h-8 w-28" />
        </div>
        <ServiceRecordsPanelSkeleton />
      </div>
    </div>
  </PageContainer>;
}
