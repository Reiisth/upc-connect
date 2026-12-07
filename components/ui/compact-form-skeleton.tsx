import { Card } from "./card";
import { compactFormGrid, compactFormSection } from "./compact-form-styles";
import { PageContainer } from "./page-container";
import { Skeleton } from "./skeleton";

export function CompactFormSkeleton({ label, fields, sections = 1, notes = false }: {
  label: string;
  fields: readonly number[];
  sections?: number;
  notes?: boolean;
}) {
  return (
    <PageContainer className="max-w-3xl">
      <div role="status" aria-label={`Loading ${label}`} aria-busy="true" data-page-loading="true" className="space-y-4">
        {Array.from({ length: sections }, (_, section) => (
          <Card key={section} aria-hidden="true" className={`space-y-4 ${compactFormSection}`}>
            <div className="flex h-8 items-center gap-2"><Skeleton className="size-4" /><Skeleton className="h-4 w-36" /></div>
            <div className={compactFormGrid}>
              {fields.map((span, index) => (
                <div key={index} className={span === 2 ? "space-y-2 sm:col-span-2" : "space-y-2"}>
                  <Skeleton className="h-5 w-24" />
                  <Skeleton className={notes && index === fields.length - 1 ? "h-24 rounded-2xl" : "h-9 rounded-2xl sm:h-11 md:h-9"} />
                </div>
              ))}
            </div>
            {section === sections - 1 && <div className="flex flex-wrap justify-end gap-2 border-t border-slate-200 pt-3">
              <Skeleton className="h-9 w-20 rounded-2xl" /><Skeleton className="h-9 w-32 rounded-2xl" />
            </div>}
          </Card>
        ))}
      </div>
    </PageContainer>
  );
}
