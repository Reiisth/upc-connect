"use client";

import { usePortalBranch } from "@/components/portal-branch-context";
import { BranchCard } from "@/components/ui/branch-card";
import { Card } from "@/components/ui/card";
import { PageContainer } from "@/components/ui/page-container";
import { Skeleton } from "@/components/ui/skeleton";
import { logColumns, logWorkspace } from "./layout-styles";

export default function Loading() {
  const { branchId } = usePortalBranch();
  const grid = logColumns(!branchId);
  return (
    <PageContainer className="h-full min-h-0">
      <div role="status" aria-label="Loading system activity" aria-busy="true" data-page-loading="true" className="h-full min-h-0">
        <div aria-hidden="true" className={logWorkspace}>
          <BranchCard context={
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-3"><Skeleton className="size-8" /><Skeleton className="h-8 w-36" /></div>
              <div className="flex items-center gap-3"><Skeleton className="h-4 w-32" /><Skeleton className="h-9 w-28 rounded-2xl" /></div>
            </div>
          } />
          <div className="flex items-center gap-2">
            <Skeleton className="h-9 min-w-0 flex-1 rounded-2xl sm:max-w-72" /><Skeleton className="h-9 w-20 rounded-2xl" />
          </div>
          <Card className="min-h-0 divide-y divide-slate-100 overflow-hidden rounded-2xl">
            <div className={`flex gap-3 bg-slate-50 px-4 py-2 sm:grid ${grid}`}>
              {Array.from({ length: branchId ? 3 : 4 }, (_, index) => <Skeleton key={index} className="h-4 w-16 max-w-full" />)}
            </div>
            {Array.from({ length: 8 }, (_, index) => <div key={index}
              className={`grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-1 px-4 py-2.5 ${grid}`}>
              <Skeleton className="h-4 w-32 max-w-full" />
              <Skeleton className="col-start-1 h-5 w-40 max-w-full sm:col-start-auto" />
              <Skeleton className="col-start-1 h-4 w-24 max-w-full sm:col-start-auto" />
              {!branchId && <Skeleton className="col-start-1 h-4 w-20 max-w-full sm:col-start-auto" />}
              <Skeleton className="col-start-2 row-start-1 size-4 sm:col-start-auto sm:row-start-auto" />
            </div>)}
          </Card>
        </div>
      </div>
    </PageContainer>
  );
}
