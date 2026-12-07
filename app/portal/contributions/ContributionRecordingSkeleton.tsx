"use client";

import { BranchCard } from "@/components/ui/branch-card";
import { Card, CardContent, standardCardPadding } from "@/components/ui/card";
import { FormActions } from "@/components/ui/form-actions";
import { PageContainer } from "@/components/ui/page-container";
import { Skeleton } from "@/components/ui/skeleton";
import { usePortalBranch } from "@/components/portal-branch-context";
import { recordingColumns, recordingFormPane, recordingLayout } from "./new/layout-styles";

export function ContributionRecordingSkeleton({ service = false }: { service?: boolean }) {
  const { branchId } = usePortalBranch();

  return (
    <PageContainer>
      <div className={recordingLayout} aria-hidden="true">
        <BranchCard context={
          <div className="flex items-center gap-3 sm:gap-4">
            <Skeleton className="size-7 shrink-0 sm:size-8 lg:size-9" />
            <div className="space-y-1">
              <Skeleton className="h-8 w-44 sm:h-9 lg:h-[45px]" />
              {service && <Skeleton className="h-4 w-40" />}
            </div>
          </div>
        } />
        <div className={recordingColumns}>
          <div className={recordingFormPane}>
            <Card className={`space-y-4 ${standardCardPadding}`}>
              <HeadingSkeleton />
              <div className="grid gap-4 sm:grid-cols-2">
                {!service && !branchId && <FieldSkeleton className="sm:col-span-2" labelWidth="w-24" />}
                <FieldSkeleton labelWidth="w-28" />
                {!service && <FieldSkeleton labelWidth="w-12" />}
                <FieldSkeleton labelWidth="w-28" />
                <FieldSkeleton labelWidth="w-24" />
                <FieldSkeleton labelWidth="w-24" />
                {!service && <FieldSkeleton labelWidth="w-28" />}
                <FieldSkeleton className="sm:col-span-2" labelWidth="w-12" multiline />
              </div>
              <FormActions className="pt-3">
                <Skeleton className="h-9 rounded-2xl sm:h-11 sm:w-20 md:h-9" />
                <Skeleton className="h-9 rounded-2xl sm:h-11 sm:w-36 md:h-9" />
              </FormActions>
            </Card>
          </div>
          <Card className="min-w-0 lg:min-h-0 lg:max-h-full lg:overflow-hidden">
            <CardContent className={standardCardPadding}>
              <HeadingSkeleton />
              <div className="divide-y divide-slate-100">
                {Array.from({ length: 4 }, (_, index) => (
                  <div key={index} className="flex justify-between gap-3 py-3">
                    <div className="space-y-1">
                      <Skeleton className="h-4 w-28" />
                      <Skeleton className="h-3 w-14" />
                    </div>
                    <Skeleton className="h-5 w-16" />
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>
        </div>
      </div>
      <span role="status" className="sr-only">Loading {service ? "service contribution recording" : "new contribution"}</span>
    </PageContainer>
  );
}

function HeadingSkeleton() {
  return (
    <div className="flex h-[33px] items-start gap-2 border-b border-slate-200 pb-2">
      <Skeleton className="mt-1 size-4" />
      <Skeleton className="mt-1 h-4 w-40" />
    </div>
  );
}

function FieldSkeleton({ className = "", labelWidth, multiline = false }: {
  className?: string;
  labelWidth: string;
  multiline?: boolean;
}) {
  return (
    <div className={className}>
      <div className="mb-2 flex h-5 items-center"><Skeleton className={`h-3 ${labelWidth}`} /></div>
      <Skeleton className={`rounded-2xl ${multiline ? "h-[90px] md:h-[78px]" : "h-9 sm:h-11 md:h-9"}`} />
    </div>
  );
}
