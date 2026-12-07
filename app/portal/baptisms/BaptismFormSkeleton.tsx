import { compactFormGrid, compactFormSection } from "@/components/ui/compact-form-styles";
import { FormActions } from "@/components/ui/form-actions";
import { FormSection } from "@/components/ui/form-section";
import { PageContainer } from "@/components/ui/page-container";
import { Skeleton } from "@/components/ui/skeleton";

const fields = [
  { name: "Branch", width: "w-24", full: true },
  { name: "Member", width: "w-16", full: true },
  { name: "Type", width: "w-24" },
  { name: "Date", width: "w-24" },
  { name: "Officiated By", width: "w-24" },
  { name: "Location", width: "w-16" },
  { name: "Notes", width: "w-12", full: true },
];

export function BaptismFormSkeleton({ editing = false }: { editing?: boolean }) {
  return (
    <PageContainer className="max-w-3xl">
      <div aria-hidden="true">
        <FormSection title={editing ? "Baptism Details" : "Baptism Entry"} icon={<Skeleton className="size-4" />} className={compactFormSection}>
          <div className={compactFormGrid}>
            {fields.map(({ name, width, full }) => (
              <div key={name} className={full ? "sm:col-span-2" : undefined}>
                <div className="mb-2 flex h-5 items-center"><Skeleton className={`h-3 ${width}`} /></div>
                <Skeleton className={`rounded-2xl ${name === "Notes" ? "h-[90px] md:h-[78px]" : "h-9 sm:h-11 md:h-9"}`} />
              </div>
            ))}
          </div>
          <FormActions className="pt-3">
            <Skeleton className="h-9 rounded-2xl sm:h-11 sm:w-20 md:h-9" />
            <Skeleton className={editing ? "h-9 rounded-2xl sm:h-11 sm:w-28 md:h-9" : "h-9 rounded-2xl sm:h-11 sm:w-40 md:h-9"} />
          </FormActions>
        </FormSection>
      </div>
      <span role="status" className="sr-only">Loading {editing ? "baptism record for editing" : "new baptism record"}</span>
    </PageContainer>
  );
}
