import { Card } from "@/components/ui/card";
import { compactFormGrid, compactFormSection } from "@/components/ui/compact-form-styles";
import { PageContainer } from "@/components/ui/page-container";
import { Skeleton } from "@/components/ui/skeleton";

export function AdministrationFormSkeleton({ label, fields, wide = false, branch = false }: {
  label: string;
  fields: number[];
  wide?: boolean;
  branch?: boolean;
}) {
  return (
    <PageContainer className={wide ? undefined : "max-w-3xl"}>
      <div role="status" aria-label={`Loading ${label}`} aria-busy="true" className="space-y-4" data-page-loading="true">
        {branch && <Skeleton aria-hidden="true" className="h-[85px] rounded-3xl" />}
        <Card aria-hidden="true" className={`space-y-4 ${compactFormSection}`}>
          <div className="flex h-8 items-center gap-2"><Skeleton className="size-4" /><Skeleton className="h-4 w-36" /></div>
          <div className={compactFormGrid}>
            {fields.map((span, index) => (
              <div key={index} className={span === 2 ? "space-y-2 sm:col-span-2" : "space-y-2"}>
                <Skeleton className="h-5 w-24" />
                <Skeleton className="h-9 rounded-2xl sm:h-11 md:h-9" />
              </div>
            ))}
          </div>
          <div className="flex flex-wrap justify-end gap-2 border-t border-slate-200 pt-3">
            <Skeleton className="h-9 w-20 rounded-2xl" /><Skeleton className="h-9 w-32 rounded-2xl" />
          </div>
        </Card>
      </div>
    </PageContainer>
  );
}

export function AdministrationTableSkeleton({ label, columns, actionWidth, mobileCards = true }: {
  label: string;
  columns: number;
  actionWidth: string;
  mobileCards?: boolean;
}) {
  return (
    <PageContainer>
      <div role="status" aria-label={`Loading ${label}`} aria-busy="true" className="space-y-4" data-page-loading="true">
        <div aria-hidden="true" className="flex justify-end"><Skeleton className={`h-11 rounded-2xl md:h-9 ${actionWidth}`} /></div>
        {mobileCards && <div className="space-y-2 sm:hidden" aria-hidden="true">
          {[0, 1, 2, 3].map(row => <Card key={row} className="flex min-h-16 items-center justify-between gap-3 p-3">
            <Skeleton className="h-4 w-32" /><Skeleton className="size-3" />
          </Card>)}
        </div>}
        <div aria-hidden="true" className={`overflow-hidden rounded-2xl border border-slate-200 bg-white ${mobileCards ? "hidden sm:block" : ""}`}>
          {[0, 1, 2, 3, 4].map(row => (
            <div key={row} className={`grid gap-4 border-b border-slate-100 px-4 py-3 last:border-b-0 ${row === 0 ? "bg-slate-50" : ""}`}
              style={{ gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))` }}>
              {Array.from({ length: columns }, (_, index) => <Skeleton key={index} className="h-4 w-4/5 max-w-28" />)}
            </div>
          ))}
        </div>
      </div>
    </PageContainer>
  );
}


export function RoleEditorSkeleton({ editing }: { editing: boolean }) {
  return (
    <div className="space-y-4">
      {editing && <PageContainer>
        <Card aria-hidden="true" className="space-y-3 p-4 sm:p-5">
          <div className="flex items-center gap-3"><Skeleton className="size-9" /><Skeleton className="h-9 w-44" /></div>
          <div className="flex justify-end border-t border-slate-200 pt-3"><Skeleton className="h-9 w-24 rounded-2xl" /></div>
        </Card>
      </PageContainer>}
      <AdministrationFormSkeleton label={editing ? "role details" : "new role"} wide fields={[1, 1, 2, 2]} />
      <PageContainer>
        <Card aria-hidden="true" className={`space-y-4 ${compactFormSection}`}>
          <div className="flex h-8 items-center gap-2"><Skeleton className="size-4" /><Skeleton className="h-4 w-36" /></div>
          <div className={editing ? "space-y-2" : compactFormGrid}>
            {[0, 1, 2, 3].map(index => <Skeleton key={index} className={editing ? "h-11 rounded-2xl" : "h-14 rounded-2xl"} />)}
          </div>
        </Card>
      </PageContainer>
    </div>
  );
}
