import { Card, CardContent } from "@/components/ui/card";
import { PageContainer } from "@/components/ui/page-container";
import { MemberRecordsTabLayout } from "./MemberRecordsTabLayout";
import { Skeleton } from "@/components/ui/skeleton";

const labels = {
  profile: "Profile",
  baptisms: "Baptisms",
  contributions: "Contributions",
  attendance: "Attendance",
  "follow-ups": "Follow ups",
  migrations: "Migration",
};

export type MemberRecordsTab = keyof typeof labels;

export function MemberRecordsPanelSkeleton({ tab }: { tab: MemberRecordsTab }) {
  const metricCount = { contributions: 4, attendance: 3, "follow-ups": 2 };
  return <div role="status" aria-label={`Loading ${labels[tab]}`}
    className={tab === "profile" ? "grid gap-2.5" : "grid gap-4"}>
    {tab === "profile" ? [5, 2, 4].map((fields, index) => (
      <Card key={index} aria-hidden="true">
        <CardContent className="space-y-2.5 p-3 sm:p-4">
          <div className={index < 2 ? "flex h-9 items-center gap-1 md:h-7" : "flex h-6 items-center"}>
            <Skeleton className="h-5 w-40" />
            {index < 2 && <Skeleton className="h-5 w-5 rounded-full" />}
          </div>
          <div className={index === 0 ? "grid gap-4 sm:grid-cols-2 lg:grid-cols-3" : "grid gap-4 sm:grid-cols-2"}>
            {Array.from({ length: fields }, (_, field) => <div key={field} className="space-y-1.5">
              <Skeleton className="h-3 w-24 max-w-full" />
              <Skeleton className="h-4 w-32 max-w-full" />
            </div>)}
          </div>
        </CardContent>
      </Card>
    )) : tab === "baptisms" ? (
      <Card aria-hidden="true"><CardContent className="space-y-2.5 p-3 sm:p-4">
        <div className="grid gap-4 sm:grid-cols-2">
          {[0, 1].map(type => <div key={type} className="min-w-0 space-y-2.5">
            <div className="flex items-center gap-2"><Skeleton className="h-4 w-4" /><Skeleton className="h-5 w-36 max-w-full" /></div>
            <div className="grid gap-2 sm:grid-cols-2">
              {[0, 1, 2].map(field => <div key={field} className="space-y-1">
                <Skeleton className="h-3 w-16 max-w-full" /><Skeleton className="h-4 w-24 max-w-full" />
              </div>)}
            </div>
          </div>)}
        </div>
      </CardContent></Card>
    ) : tab === "migrations" ? <>
    <Card aria-hidden="true" className="hidden md:block">
      <div className="grid grid-cols-4 gap-3 rounded-t-xl border-b bg-slate-50 p-3">
        {Array.from({ length: 4 }, (_, i) => <Skeleton key={i} className="h-4 w-full max-w-24" />)}
      </div>
      {Array.from({ length: 4 }, (_, row) => <div key={row} className="grid grid-cols-4 gap-3 border-b p-3 last:border-b-0">
        {Array.from({ length: 4 }, (_, i) => <Skeleton key={i} className="h-4 w-full max-w-28" />)}
      </div>)}
    </Card>
    <div className="space-y-2 md:hidden" aria-hidden="true">
      {Array.from({ length: 3 }, (_, i) => <Card key={i}><CardContent className="space-y-2 p-3">
        <Skeleton className="h-5 w-32" /><Skeleton className="h-4 w-48" />
      </CardContent></Card>)}
    </div>
    </> : <>
      <Card aria-hidden="true">
        <CardContent className="space-y-4 p-5 sm:p-6">
          <div className={tab === "attendance" ? "grid grid-cols-3 gap-4" : tab === "contributions" ? "grid gap-4 sm:grid-cols-2 lg:grid-cols-4" : "grid gap-4 sm:grid-cols-2"}>
            {Array.from({ length: metricCount[tab] }, (_, i) => <div key={i} className="space-y-2">
              <Skeleton className="h-3 w-24 max-w-full" /><Skeleton className="h-8 w-20 max-w-full" />
            </div>)}
          </div>
          <Skeleton className="h-3 w-72 max-w-full" />
        </CardContent>
      </Card>
      {Array.from({ length: 3 }, (_, i) => (
        <Card key={i} aria-hidden="true"><CardContent className="space-y-2 p-4">
          <Skeleton className="h-5 w-40 max-w-full" /><Skeleton className="h-4 w-56 max-w-full" />
        </CardContent></Card>
      ))}
    </>}
  </div>;
}

export function MemberRecordsSkeleton() {
  return <PageContainer className="max-w-5xl">
    <Card className="portal-branch-glow border-[#E5EEFC]" aria-hidden="true"><CardContent className="p-4 sm:p-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3 sm:gap-4">
          <Skeleton className="h-14 w-14 shrink-0 rounded-full sm:h-16 sm:w-16" />
          <div className="space-y-2"><Skeleton className="h-7 w-40 sm:h-9 sm:w-56" /><Skeleton className="h-4 w-24" /></div>
        </div>
        <Skeleton className="h-11 w-32 md:h-9" />
      </div>
    </CardContent></Card>
    <MemberRecordsTabLayout tabStrip={
      <div className="max-w-full overflow-hidden" aria-hidden="true">
        <div className="flex w-max items-center gap-1 rounded-lg border border-[#E5EEFC] bg-white/80 p-1">
          {[16, 20, 24, 20, 24, 20].map((width, i) => <Skeleton key={i} className="h-11 rounded-md md:h-8" style={{ width: width * 4 }} />)}
        </div>
      </div>
    }>
      <MemberRecordsPanelSkeleton tab="profile" />
    </MemberRecordsTabLayout>
  </PageContainer>;
}
