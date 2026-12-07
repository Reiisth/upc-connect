import { BranchCard } from "@/components/ui/branch-card";
import { PageContainer } from "@/components/ui/page-container";
import { Skeleton } from "@/components/ui/skeleton";

export default function Loading() {
  return <PageContainer>
    <div role="status" aria-label="Loading role assignments" aria-busy="true" data-page-loading="true" className="space-y-4">
      <BranchCard context={<div className="flex items-center gap-3" aria-hidden="true">
        <Skeleton className="size-8" /><div className="space-y-1"><Skeleton className="h-8 w-36" /><Skeleton className="h-4 w-32" /></div>
      </div>} />
      <div aria-hidden="true" className="space-y-2 rounded-2xl border border-slate-200 bg-white p-4">
        {[0, 1, 2, 3, 4].map(index => <div key={index} className="grid grid-cols-2 gap-3">
          <Skeleton className="h-6 w-3/4" /><Skeleton className="h-6 w-3/4" />
        </div>)}
      </div>
    </div>
  </PageContainer>;
}
