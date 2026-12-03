import { FormActions } from "@/components/ui/form-actions";
import { FormSection } from "@/components/ui/form-section";
import { PageContainer } from "@/components/ui/page-container";
import { Skeleton } from "@/components/ui/skeleton";

export default function Loading() {
  return <PageContainer className="max-w-3xl">
    <FormSection className="rounded-3xl p-4 sm:p-5">
      <div aria-hidden="true" className="flex h-7 items-center gap-2"><Skeleton className="size-5" /><Skeleton className="h-5 w-36" /></div>
      <div aria-hidden="true" className="grid gap-5 md:grid-cols-2">
        {Array.from({ length: 7 }, (_, index) => <div key={index} className="space-y-2">
          <Skeleton className="h-5 w-24" />
          <Skeleton className="h-11 w-full rounded-2xl md:h-9" />
        </div>)}
        <div className="space-y-2 md:col-span-2"><Skeleton className="h-5 w-16" /><Skeleton className="h-36 w-full rounded-2xl" /></div>
      </div>
      <FormActions><Skeleton aria-hidden="true" className="h-11 rounded-2xl sm:w-20 md:h-9" /><Skeleton aria-hidden="true" className="h-11 rounded-2xl sm:w-36 md:h-9" /></FormActions>
      <span role="status" className="sr-only">Loading follow-up form</span>
    </FormSection>
  </PageContainer>;
}
