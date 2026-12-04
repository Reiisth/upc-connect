import { BranchCard } from "@/components/ui/branch-card";
import { Skeleton } from "@/components/ui/skeleton";

export function ServicesSkeletonHeader() {
  return <BranchCard context={<div className="flex items-center gap-3">
      <Skeleton className="size-7 shrink-0 sm:size-8 lg:size-9" />
      <Skeleton className="h-8 w-44 max-w-full sm:h-9 lg:h-10" />
    </div>} />;
}
