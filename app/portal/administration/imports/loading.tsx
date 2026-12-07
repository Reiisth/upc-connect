import { BranchCard } from "@/components/ui/branch-card";
import { Card } from "@/components/ui/card";
import { compactFormGrid, compactFormSection } from "@/components/ui/compact-form-styles";
import { PageContainer } from "@/components/ui/page-container";
import { Skeleton } from "@/components/ui/skeleton";

export default function Loading() {
  return (
    <PageContainer>
      <div className="space-y-4 sm:space-y-5" aria-hidden="true">
        <BranchCard context={<div className="flex items-center gap-3 sm:gap-4">
          <Skeleton className="size-7 sm:size-8 lg:size-9" />
          <Skeleton className="h-8 w-44 sm:h-9 lg:h-[45px]" />
        </div>} />
        <Card className={`space-y-4 ${compactFormSection}`}>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2"><Skeleton className="size-4" /><Skeleton className="h-5 w-28" /></div>
            <Skeleton className="h-9 w-28 rounded-2xl" />
          </div>
          <div className={compactFormGrid}>
            {[0, 1].map(index => <div key={index} className="space-y-2">
              <Skeleton className="h-5 w-20" /><Skeleton className="h-9 rounded-2xl sm:h-11 md:h-9" />
            </div>)}
          </div>
          <Skeleton className="h-4 w-72 max-w-full" />
          <div className="flex flex-wrap gap-2"><Skeleton className="h-9 w-32 rounded-2xl" /><Skeleton className="h-9 w-32 rounded-2xl" /></div>
          <div className="space-y-2">
            <Skeleton className="h-5 w-28" /><Skeleton className="h-10 rounded-2xl" /><Skeleton className="h-4 w-56 max-w-full" />
          </div>
          <div className="flex justify-end border-t border-slate-200 pt-3"><Skeleton className="h-9 w-full rounded-2xl sm:w-36" /></div>
          <Skeleton className="h-11 rounded-2xl" />
        </Card>
      </div>
      <span role="status" className="sr-only">Loading historical imports</span>
    </PageContainer>
  );
}
