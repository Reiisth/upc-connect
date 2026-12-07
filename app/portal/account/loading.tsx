import { BranchCard } from "@/components/ui/branch-card";
import { CompactFormSkeleton } from "@/components/ui/compact-form-skeleton";
import { PageContainer } from "@/components/ui/page-container";
import { Skeleton } from "@/components/ui/skeleton";

export default function Loading() {
  return <PageContainer className="max-w-3xl">
    <div aria-hidden="true"><BranchCard context={<div className="flex items-center gap-3">
      <Skeleton className="size-7 sm:size-8" /><Skeleton className="h-6 w-44" />
    </div>} /></div>
    <CompactFormSkeleton label="account settings" fields={[2, 2, 2]} />
  </PageContainer>;
}
