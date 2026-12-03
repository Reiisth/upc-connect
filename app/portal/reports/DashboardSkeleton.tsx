import { Card, CardContent, CardHeader, standardCardPadding } from "@/components/ui/card";
import { PageContainer } from "@/components/ui/page-container";
import { Skeleton } from "@/components/ui/skeleton";
import { dashboardChartHeader, dashboardMetricCard, dashboardMetricGrid, dashboardOverviewGrid, dashboardSecondaryGrid, dashboardSecondaryCardBody, membershipChartsGrid, membershipPlotHeight } from "./dashboard-layout";

const sections = ["Membership", "Departments", "Attendance", "Migration Analytics", "Inactivity", "Follow-ups", "Contributions", "Baptisms"];

function ChartSkeleton({ variant, height }: { variant: "donut" | "line"; height: number }) {
  const donut = variant === "donut";
  return <Card className="flex min-w-0 flex-col">
    <CardHeader className={donut ? "p-4 pb-2" : dashboardChartHeader}>
      <Skeleton className="my-0.5 h-4 w-44 max-w-full" />
      {donut && <Skeleton className="h-3 w-32" />}
    </CardHeader>
    <CardContent className="flex flex-1 flex-col p-4 pt-0">
      <div className="flex flex-wrap items-center gap-2 py-1"><Skeleton className="h-9 w-28" /><Skeleton className="h-9 w-24" /></div>
      <div className="flex min-w-0 items-center justify-center" style={{ height }}>
        {donut
          ? <Skeleton className="aspect-square w-[min(68%,13rem)] rounded-full border-[1.5rem] border-slate-200 bg-transparent" />
          : <Skeleton className="h-[80%] w-full rounded-lg" />}
      </div>
      <div className="mt-auto flex min-h-11 items-center"><Skeleton className="h-4 w-32" /></div>
    </CardContent>
  </Card>;
}

export function DashboardSkeleton() {
  return <>
    <p role="status" className="sr-only">Loading dashboard…</p>
    <div aria-hidden="true" inert>
      <PageContainer>
        <Card className="portal-branch-glow border-[#E5EEFC]">
          <CardContent className={`grid min-w-0 items-start gap-3 lg:grid-cols-[minmax(0,1fr)_auto] ${standardCardPadding}`}>
            <div className="min-w-0 space-y-3">
              <div className="flex min-w-0 items-center gap-3 sm:gap-4">
                <Skeleton className="size-7 shrink-0 sm:size-8 lg:size-9" />
                <div className="min-w-0 space-y-1">
                  <Skeleton className="h-[1.875rem] w-44 max-w-full sm:h-9 lg:h-10 lg:w-64" />
                  <Skeleton className="h-5 w-32 max-w-full" />
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <Skeleton className="h-11 w-40 rounded-full" />
                <Skeleton className="h-11 w-32 rounded-full" />
              </div>
            </div>
            <div className="flex min-w-0 items-center justify-between gap-3 lg:justify-end">
              <Skeleton className="h-4 w-44 min-w-0" />
              <Skeleton className="h-11 w-36 max-w-[50%] shrink-0 rounded-2xl md:h-9" />
            </div>
          </CardContent>
        </Card>

        <div className="min-w-0 space-y-7">
          <div className={dashboardOverviewGrid}>
            <Card className="min-w-0 border-blue-200/70">
              <CardContent className="flex h-full min-w-0 flex-col gap-2 p-5 sm:p-6">
                <div className="grid min-w-0 grid-cols-[minmax(0,1fr)_minmax(0,0.85fr)] items-start gap-3 sm:gap-5">
                  <div className="space-y-1">
                    <Skeleton className="h-6 w-28 max-w-full" />
                    <Skeleton className="h-12 w-32 max-w-full sm:h-[3.75rem]" />
                    <Skeleton className="h-4 w-28 max-w-full" />
                  </div>
                  <div className="min-w-0 space-y-2">
                    <Skeleton className="ml-auto h-6 w-20 max-w-full" />
                    <Skeleton className="aspect-[320/88] w-full" />
                    <div className="flex flex-wrap justify-end gap-x-3 gap-y-1"><Skeleton className="h-3 w-12" /><Skeleton className="h-3 w-12" /></div>
                  </div>
                </div>
                <div className="mt-auto grid grid-cols-2 divide-x divide-slate-200 border-t border-slate-200/80 pt-4">
                  <div className="min-w-0 space-y-1 pr-4"><Skeleton className="h-5 w-24 max-w-full sm:h-6" /><Skeleton className="h-8 w-16 sm:h-9" /></div>
                  <div className="min-w-0 space-y-1 pl-4"><Skeleton className="h-5 w-24 max-w-full sm:h-6" /><Skeleton className="h-8 w-16 sm:h-9" /></div>
                </div>
              </CardContent>
            </Card>
            <div className={dashboardSecondaryGrid}>
              {[0, 1, 2, 3].map(index => <Card key={index} className="min-w-0"><CardContent className={dashboardSecondaryCardBody}>
                <Skeleton className="h-6 w-36 max-w-full" />
                <div className="mt-1 flex min-w-0 flex-col gap-1 lg:flex-row lg:items-center lg:justify-between lg:gap-3">
                  <Skeleton className="h-6 w-24 max-w-full sm:h-8 xl:h-9 2xl:h-12" />
                  {index !== 2 && <Skeleton className="h-6 w-16 max-w-[45%]" />}
                </div>
              </CardContent></Card>)}
            </div>
          </div>

          <div className="min-w-0 space-y-4">
            <div className="max-w-full overflow-hidden">
              <div className="ui-tab-list flex w-max max-w-none">
                {sections.map(label => <span key={label} className="ui-tab-trigger"><span className="rounded bg-slate-200 text-transparent motion-safe:animate-pulse">{label}</span></span>)}
              </div>
            </div>
            <Card className="min-w-0"><CardContent className="min-w-0 space-y-4 p-4 sm:p-6">
              <Skeleton className="h-7 w-32" />
              <div className={`${dashboardMetricGrid} xl:grid-cols-4`}>
                {[0, 1, 2, 3].map(index => <Card key={index} className={dashboardMetricCard}>
                  <Skeleton className="h-6 w-32 max-w-full" />
                  <div className="flex flex-wrap items-center justify-between gap-1"><Skeleton className="h-7 w-16" />{(index === 1 || index === 2) && <Skeleton className="h-6 w-14" />}</div>
                </Card>)}
              </div>
              <div className={membershipChartsGrid}>
                <ChartSkeleton variant="donut" height={membershipPlotHeight.distribution} />
                <div className="grid min-w-0 gap-3">
                  <ChartSkeleton variant="line" height={membershipPlotHeight.registrations} />
                  <ChartSkeleton variant="line" height={membershipPlotHeight.status} />
                </div>
              </div>
            </CardContent></Card>
          </div>
        </div>

        <Card><CardContent className={`min-w-0 space-y-5 ${standardCardPadding}`}>
          <div>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-3"><Skeleton className="h-7 w-44" /><Skeleton className="h-6 w-16 rounded-full" /></div>
              <Skeleton className="h-11 w-40 rounded-2xl md:h-9" />
            </div>
            <Skeleton className="mt-2 h-4 w-80 max-w-full" />
          </div>
          <div className="space-y-4 border-t pt-5"><Skeleton className="h-7 w-32" /><Skeleton className="h-32 w-full" /></div>
        </CardContent></Card>
      </PageContainer>
    </div>
  </>;
}
