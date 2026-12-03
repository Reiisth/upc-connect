import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { FeedbackMessage } from "@/components/ui/feedback-message";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import type { AnalyticsDateRange, AnalyticsGrouping } from "@/lib/analytics/types";
import type { MigrationAnalytics } from "@/lib/member-migrations/server";
import { manilaDateFromTimestamp } from "@/lib/inactivity/calculate";
import MigrationMovementChart from "./MigrationMovementChart";
import MigrationFlow from "./MigrationFlow";
import DashboardMetrics from "./DashboardMetrics";
import { dashboardChartGrid, dashboardChartHeader, dashboardChartTitle } from "./dashboard-layout";
import { formatReportNumber } from "./presentation";

export default function MigrationAnalyticsPanel({ data, range, grouping = "week", headingLevel = 2 }: {
  data: MigrationAnalytics; range: AnalyticsDateRange; grouping?: AnalyticsGrouping; headingLevel?: 2 | 3;
}) {
  const Heading = headingLevel === 3 ? "h3" : "h2";
  return <div className="min-w-0 space-y-4 tabular-nums">
    {range.from < (manilaDateFromTimestamp(data.trackingStartedAt) ?? "") && <FeedbackMessage variant="warning">Earlier movement history is unavailable.</FeedbackMessage>}
    <DashboardMetrics items={([
        ["Transfer Events", data.totals.transfers], ["Distinct Members Moved", data.totals.members],
        ["Departures", data.totals.departures], ["Returns", data.totals.returns],
      ] as const).map(([label, value]) => ({ label, value: formatReportNumber(value) }))} />
    <div className={dashboardChartGrid}>
    <MigrationFlow data={data} range={range} compact />
    <div className="grid min-w-0 gap-3">
    <Card className="min-w-0">
      <CardHeader className={dashboardChartHeader}><Heading className={dashboardChartTitle}>Movement by Branch</Heading></CardHeader>
      <CardContent className="pt-2">
      <div className="[&>.portal-table-shell]:max-h-80">
      <Table mobileCards><TableHeader><TableRow>{["Branch","Transfers In","Transfers Out","Departures","Returns","Net"].map(label => <TableHead key={label}>{label}</TableHead>)}</TableRow></TableHeader>
        <TableBody>{data.branches.length ? data.branches.map(branch => <TableRow key={branch.id}><TableCell data-label="Branch">{branch.name}</TableCell>{([['Transfers In',branch.incoming],['Transfers Out',branch.outgoing],['Departures',branch.departures],['Returns',branch.returns],['Net',branch.net]] as const).map(([label,value]) => <TableCell key={label} data-label={label} className="text-right">{value.toLocaleString("en-PH")}</TableCell>)}</TableRow>) : <TableRow><TableCell colSpan={6}>No branch movements in this selection.</TableCell></TableRow>}</TableBody>
      </Table>
      </div>
      </CardContent>
    </Card>
    <MigrationMovementChart key={`${range.from}:${range.to}:${grouping}:${data.branches.map(branch => branch.id).join(",")}`} trend={data.trend} branches={data.branches} range={range} grouping={grouping} />
    </div>
    </div>
  </div>;
}
