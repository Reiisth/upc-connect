import { BranchCard } from "@/components/ui/branch-card";
import { Card, CardContent, standardCardPadding } from "@/components/ui/card";
import { PageContainer } from "@/components/ui/page-container";
import { Skeleton } from "@/components/ui/skeleton";
import { MemberRecordsTabLayout } from "./MemberRecordsTabLayout";

const labels = {
  profile: "Profile",
  baptisms: "Baptisms",
  contributions: "Contributions",
  attendance: "Attendance",
  "follow-ups": "Follow ups",
  migrations: "Migration",
};

export type MemberRecordsTab = keyof typeof labels;

export function memberRecordsLoadingTab(value: string | null): MemberRecordsTab {
  return value && Object.hasOwn(labels, value) ? value as MemberRecordsTab : "profile";
}

function Fields({ count, profile }: { count: number; profile?: boolean }) {
  return Array.from({ length: count }, (_, index) => (
    <div key={index} className={profile && count === 4 && index === 3 ? "sm:col-span-2" : undefined}>
      <div className="flex h-4 items-center"><Skeleton className="h-3 w-20 max-w-full" /></div>
      <div className={profile ? "mt-1 flex h-5 items-center" : "flex h-5 items-center"}><Skeleton className="h-4 w-32 max-w-full" /></div>
    </div>
  ));
}

function ProfileSkeleton() {
  return [5, 2, 4].map((fields, index) => (
    <Card key={index} aria-hidden="true"><CardContent className={`space-y-2.5 ${standardCardPadding}`}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className={index < 2 ? "flex h-9 items-center gap-2 md:h-7" : "flex h-6 items-center gap-2"}>
          <Skeleton className="size-4 shrink-0" /><Skeleton className="h-4 w-32" />
          {index < 2 && <Skeleton className="size-5 rounded-full" />}
        </div>
        {index > 0 && <Skeleton className="h-6 w-20 rounded-full" />}
      </div>
      <div className={index === 0 ? "grid gap-x-8 gap-y-4 sm:grid-cols-2 lg:grid-cols-3" : "grid gap-x-8 gap-y-4 sm:grid-cols-2"}>
        <Fields count={fields} profile />
      </div>
    </CardContent></Card>
  ));
}

function PaginationSkeleton() {
  return <div aria-hidden="true" className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between sm:gap-3">
    <Skeleton className="h-4 w-40 sm:h-5" />
    <div className="flex items-center justify-between gap-2 sm:justify-start">
      <Skeleton className="h-9 w-16 rounded-2xl sm:h-11 sm:w-20 md:h-8" />
      <Skeleton className="h-4 w-16 sm:h-5" />
      <Skeleton className="h-9 w-16 rounded-2xl sm:h-11 sm:w-20 md:h-8" />
    </div>
  </div>;
}

const pageRows = Array.from({ length: 10 }, (_, index) => index);

function MigrationSkeleton() {
  return <>
    <Card aria-hidden="true" className="hidden max-h-[min(70vh,44rem)] overflow-hidden rounded-2xl sm:block">
      <div className="grid grid-cols-4 gap-3 border-b bg-slate-50 px-4 py-2">
        {[0, 1, 2, 3].map(column => <Skeleton key={column} className="h-4 w-full max-w-24" />)}
      </div>
      {pageRows.map(row => <div key={row} className="grid grid-cols-4 items-center gap-3 border-b px-4 py-3 last:border-b-0">
        {[0, 1, 2, 3].map(column => <Skeleton key={column} className={column === 1 ? "h-6 w-full max-w-20 rounded-full" : "h-4 w-full max-w-28"} />)}
      </div>)}
    </Card>
    <div className="space-y-3 sm:hidden" aria-hidden="true">
      <Skeleton className="ml-auto h-9 w-16" />
      {pageRows.map(row => <Card key={row}><CardContent className={`flex min-h-16 items-center gap-2.5 ${standardCardPadding}`}>
        <Skeleton className="size-10 shrink-0 rounded-full" />
        <div className="min-w-0 flex-1 space-y-1"><Skeleton className="h-4 w-32 max-w-full" /><Skeleton className="h-3 w-36 max-w-full" /></div>
        <div className="space-y-2"><Skeleton className="h-6 w-16 rounded-full" /><Skeleton className="ml-auto size-3" /></div>
      </CardContent></Card>)}
    </div>
    <PaginationSkeleton />
  </>;
}

const summaryLayouts = {
  contributions: { grid: "grid grid-cols-2 gap-4 lg:grid-cols-4", count: 4, figure: "h-8 sm:h-9" },
  attendance: { grid: "grid grid-cols-3 gap-3 sm:gap-4", count: 3, figure: "h-8 sm:h-12" },
  "follow-ups": { grid: "grid min-w-0 flex-1 grid-cols-2 gap-2 sm:gap-4", count: 2, figure: "h-8 sm:h-12" },
};

function HistorySkeleton({ tab }: { tab: keyof typeof summaryLayouts }) {
  const layout = summaryLayouts[tab];
  return <>
    <Card aria-hidden="true"><CardContent className={`space-y-2.5 ${standardCardPadding}`}>
      <div className={tab === "follow-ups" ? "flex items-start justify-between gap-2 sm:gap-4" : undefined}>
       <div className={layout.grid}>
        {Array.from({ length: layout.count }, (_, index) => <div key={index} className="space-y-2">
          <div className="flex h-4 items-center"><Skeleton className="h-3 w-24 max-w-full" /></div>
          <Skeleton className={layout.figure + " w-24 max-w-full"} />
        </div>)}
       </div>
       {tab === "follow-ups" && <Skeleton className="h-6 w-24 max-w-[36%] shrink-0 rounded-full" />}
      </div>
      {tab === "follow-ups" && <div className="flex flex-wrap items-end gap-2">
        <Skeleton className="h-11 w-36 max-w-full rounded-2xl md:h-9" />
        <Skeleton className="ml-auto h-11 w-44 max-w-full rounded-2xl md:h-9" />
      </div>}
    </CardContent></Card>
    {(tab === "follow-ups" ? pageRows.slice(0, 3) : pageRows).map(row => (
      <Card key={row} aria-hidden="true"><CardContent className={`space-y-2 ${standardCardPadding}`}>
        <div className="flex flex-wrap items-center justify-between gap-3"><Skeleton className="h-5 w-40 max-w-full" /><Skeleton className={tab === "contributions" ? "h-7 w-20" : "h-6 w-20 rounded-full"} /></div>
        <Skeleton className="h-4 w-56 max-w-full" />
        {tab !== "contributions" && <Skeleton className="h-4 w-44 max-w-full" />}
      </CardContent></Card>
    ))}
    {tab !== "follow-ups" && <PaginationSkeleton />}
  </>;
}

export function MemberRecordsPanelSkeleton({ tab }: { tab: MemberRecordsTab }) {
  return <div role="status" aria-label={`Loading ${labels[tab]}`}
    className={tab === "profile" ? "grid min-w-0 gap-2.5" : "grid min-w-0 gap-3"}>
    {tab === "profile" ? <ProfileSkeleton /> : tab === "baptisms" ? (
      <Card aria-hidden="true"><CardContent className={`space-y-2.5 ${standardCardPadding}`}>
        <div className="grid gap-4 sm:grid-cols-2">
          {[0, 1].map(type => <div key={type} className="min-w-0 space-y-2.5">
            <div className="flex h-6 items-center gap-2"><Skeleton className="h-4 w-4" /><Skeleton className="h-4 w-36 max-w-full" /></div>
            <div className="grid gap-2 sm:grid-cols-2"><Fields count={3} /></div>
          </div>)}
        </div>
      </CardContent></Card>
    ) : tab === "migrations" ? <MigrationSkeleton /> : <HistorySkeleton tab={tab} />}
  </div>;
}

export function MemberRecordsSkeleton({ tab = "profile" }: { tab?: MemberRecordsTab }) {
  return <PageContainer className="max-w-5xl">
    <div aria-hidden="true"><BranchCard context={
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex min-w-0 items-center gap-3 sm:gap-4">
          <div className="relative shrink-0"><Skeleton className="size-14 rounded-full sm:size-16" /><Skeleton className="absolute bottom-0 right-0 size-4 rounded-full border-2 border-white" /></div>
          <div className="min-w-0">
            <Skeleton className="h-7 w-36 max-w-full sm:h-9 sm:w-56" />
            <div className="mt-1 flex min-h-6 flex-wrap items-center gap-x-3 gap-y-1">
              <div className="flex items-center gap-1.5"><Skeleton className="size-4" /><Skeleton className="h-3 w-20" /></div>
              <div className="flex min-h-6 items-center gap-1.5 border-l border-slate-300 pl-3">
                <Skeleton className="h-3 w-20" /><Skeleton className="size-3.5" />
              </div>
            </div>
          </div>
        </div>
        <Skeleton className="h-11 w-32 rounded-2xl md:h-9" />
      </div>
    }>
      <div className="flex flex-wrap justify-end gap-2 border-t border-[#E5EEFC] pt-3">
        <Skeleton className="h-11 w-32 rounded-2xl md:h-9" /><Skeleton className="h-11 w-32 rounded-2xl md:h-9" />
      </div>
    </BranchCard></div>
    <MemberRecordsTabLayout tabStrip={
      <div className="max-w-full overflow-hidden" aria-hidden="true">
        <div className="ui-tab-list flex w-max max-w-none">
          {Object.values(labels).map(label => (
            <span key={label} className="ui-tab-trigger">
              <span className="rounded bg-slate-200 text-transparent motion-safe:animate-pulse">{label}</span>
            </span>
          ))}
        </div>
      </div>
    }>
      <MemberRecordsPanelSkeleton tab={tab} />
    </MemberRecordsTabLayout>
  </PageContainer>;
}
