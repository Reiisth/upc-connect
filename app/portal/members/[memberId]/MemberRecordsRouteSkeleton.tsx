"use client";

import { Suspense } from "react";
import { useSearchParams } from "next/navigation";
import { MemberRecordsSkeleton, memberRecordsLoadingTab } from "./MemberRecordsSkeleton";

function RequestedTabSkeleton() {
  const params = useSearchParams();
  return <MemberRecordsSkeleton tab={memberRecordsLoadingTab(params?.get("tab") ?? null)} />;
}

export function MemberRecordsRouteSkeleton() {
  return <Suspense fallback={<MemberRecordsSkeleton />}><RequestedTabSkeleton /></Suspense>;
}
