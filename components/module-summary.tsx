"use client";
import { formatBaptismType, type BaptismType } from "@/app/portal/baptisms/types";
import { HOLY_GHOST_COLOR } from "@/lib/chart-colors";
import { ArrowUpRight, ArrowDownRight, ArrowRight, ClipboardList, Droplets, Flame, HandCoins, Calculator } from "lucide-react";
import { contributionTicker } from "@/lib/contribution-comparison";
import { useState } from "react";
import { ListMetricCard } from "@/components/ui/list-metric-card";
import ScopedReportChart from "@/app/portal/reports/ScopedReportChart";
import { formatReportMoney, formatReportNumber } from "@/app/portal/reports/presentation";

export type ModuleKind = "attendance" | "baptisms" | "contributions";
type Value = number | string | null;
export type ModuleSummary = {
  module: ModuleKind; from: string; to: string;
  comparison?: {from:string;to:string;totals:ModuleSummary["totals"]};
  totals: ({ branchId: string | null } & Record<string, Value>)[];
  trend: { branchId: string | null; period: string; value: Value; water?:number; holyGhost?:number }[];
  breakdown: { branchId: string | null; label: string; value: Value }[];
};

export default function ModuleMiniDashboard({ data, branchId, branchName, branches = [], loadBranchSummary, metricsOnly = false, singleBaptismType }: {
  data: ModuleSummary; branchId: string; branchName: string; branches?: { id: string; name: string }[];
  loadBranchSummary?: (branchId: string) => Promise<ModuleSummary>;
  metricsOnly?: boolean;
  singleBaptismType?: BaptismType;
}) {
  const [showBreakdown, setShowBreakdown] = useState(false);
  const id = branchId === "all" ? null : branchId;
  const total = data.totals.find(row => row.branchId === id);
  const number = (key: string) => formatReportNumber(typeof total?.[key] === "number" ? total[key] as number : key === "average" ? null : 0);
  const money = (key: string) => formatReportMoney(typeof total?.[key] === "string" ? total[key] as string : key === "average" ? null : "0.00");
  const isMoney = data.module === "contributions";
  const isBaptism=data.module==="baptisms",hasComparison=isMoney||isBaptism;
  const metrics = singleBaptismType ? [[`${formatBaptismType(singleBaptismType)} Baptisms`, number("count")]] : data.module === "attendance" ? [
    ["Attendance Records", number("count")], ["Physical Check-ins", number("physical")], ["Average / Completed Service", number("average")],
  ] : data.module === "baptisms" ? [
    ["Dated Baptism Records", number("count")], ["Water Records", number("water")], ["Holy Ghost Records", number("holyGhost")],
  ] : [["Total Received", money("amount")], ["Contribution Records", number("count")], ["Average Contribution", money("average")]];
  const previous = data.comparison?.totals.find(row => row.branchId === id);
  const metricIcons = metricsOnly
    ? isBaptism ? [singleBaptismType === "water" ? Droplets : singleBaptismType === "holy_ghost" ? Flame : ClipboardList, Droplets, Flame] : [HandCoins, ClipboardList, Calculator]
    : undefined;
  const comparisonKeys = isMoney ? ["amount", "count", "average"] : ["count", "water", "holyGhost"];
  const metricCards = (
    <div className="grid grid-cols-2 gap-3 tabular-nums lg:grid-cols-3">
      {metrics.map(([label, value], index) => {
        const Icon = metricIcons?.[index];
        const comparisonKey = comparisonKeys[index];
        return (
          <ListMetricCard key={label} label={label} value={value} featured={index === 0}
            icon={Icon ? <Icon /> : undefined}
            figureClassName={metricIcons ? undefined : "text-2xl sm:text-3xl"}
            className={singleBaptismType ? "col-span-2 lg:col-span-1" : hasComparison && index === 0 ? "col-span-2 lg:col-span-1" : undefined}>
            {hasComparison && <ModuleComparison
              label={isMoney ? "Contribution" : "Baptism"}
              current={total?.[comparisonKey] ?? (isMoney && index === 2 ? null : 0)}
              previous={Number(previous?.count ?? 0) > 0 ? previous?.[comparisonKey] ?? null : null}
              context={data.comparison ? `${data.comparison.from} to ${data.comparison.to}` : undefined}
            />}
          </ListMetricCard>
        );
      })}
    </div>
  );
  const baptismNote = isBaptism && <p className="text-xs text-slate-500">{number("undated")} undated records in this branch scope are excluded from the dated period. Types count records, not distinct people.</p>;
  if (metricsOnly) return <section aria-label={isBaptism ? "Baptism metrics" : "Contribution metrics"} className={isBaptism ? "space-y-3" : undefined}>{metricCards}{baptismNote}</section>;
  const months: string[] = [];
  const month = new Date(`${data.from.slice(0,7)}-01T00:00:00Z`);
  const monthCount=hasComparison?(Number(data.to.slice(0,4))-Number(data.from.slice(0,4)))*12+Number(data.to.slice(5,7))-Number(data.from.slice(5,7))+1:data.module==="baptisms"?12:6;
  for (let i=0;i<monthCount;i++) { months.push(`${month.toISOString().slice(0,7)}-01`); month.setUTCMonth(month.getUTCMonth()+1); }
  const labels = months.map(date => new Intl.DateTimeFormat("en-PH", {month:"short",...(hasComparison&&data.from.slice(0,4)!==data.to.slice(0,4)?{year:"2-digit" as const}:{}),timeZone:"UTC"}).format(new Date(`${date}T00:00:00Z`)));
  const names: Record<string,string> = {present:"Present",absent:"Absent",excused:"Excused",water:"Water",holy_ghost:"Holy Ghost",member:"Member",visitor:"Visitor",anonymous:"Anonymous"};
  const categories = data.module === "attendance" ? ["present","excused","absent"] : data.module === "baptisms" ? ["water","holy_ghost"] : ["member","visitor","anonymous"];
  const title = data.module === "attendance" ? "Physical Attendance Trend" : data.module === "baptisms" ? "Baptisms Over Time" : "Contributions Over Time";
  const breakdownTitle = data.module === "attendance" ? "Recorded Attendance Status" : data.module === "baptisms" ? "Baptism Records by Type" : "Amount by Contributor Type";
  function trendSeries(scope: string | null, summary = data) {
    const points = new Map(summary.trend.filter(row => row.branchId === scope).map(row => [row.period, row]));
    return isBaptism
      ? [{ label: "Water", color: "#365FA6", values: months.map(period => points.get(period)?.water ?? 0) },
         { label: "Holy Ghost", color: HOLY_GHOST_COLOR, values: months.map(period => points.get(period)?.holyGhost ?? 0) }]
      : [{ label: isMoney ? "Amount Received" : "Physical Check-ins", values: months.map(period => points.get(period)?.value ?? (isMoney ? "0.00" : 0)) }];
  }
  const breakdownSeries = (scope: string | null, summary = data) => [{
    label: isMoney ? "Amount Received" : "Records",
    values: categories.map(label => summary.breakdown.find(row => row.branchId === scope && row.label === label)?.value ?? (isMoney ? "0.00" : 0)),
  }];
  const breakdownLabels = categories.map(key => names[key]);
  return <section aria-label="Module mini dashboard" className="space-y-3 tabular-nums">
    <p className="text-xs text-slate-500">{branchName} · {data.from} to {data.to}{hasComparison?" · Selected date range":" · Last "+(data.module === "baptisms" ? 12 : 6)+" calendar months, through today. Other filters below apply to the table only."}</p>
    {metricCards}
    {baptismNote}
    <div className="grid min-w-0 gap-3 lg:grid-cols-3">
      <div className="min-w-0 lg:col-span-2"><ScopedReportChart compact title={title} kind={isMoney ? "bar" : "line"} money={isMoney} moneyScale={isMoney?"absolute":"relative"} labels={labels}
        series={trendSeries(id)} branches={branches.map(branch => ({ ...branch, labels, series: loadBranchSummary ? [] : trendSeries(branch.id) }))}
        loadBranchAction={loadBranchSummary && (async branch => ({ labels, series: trendSeries(null, await loadBranchSummary(branch)) }))}
        description={data.module === "attendance" ? "Completed Services only. Present only; includes visiting and inactive Members." : "Monthly totals in the period above."}
        emptyMessage={`No ${data.module === "attendance" ? "physical attendance" : data.module} data for this period.`} /></div>
      <div className="min-w-0"><button type="button" className="inline-flex min-h-11 items-center rounded-xl px-3 text-sm font-medium text-[#365FA6] focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#365FA6] lg:hidden" onClick={() => setShowBreakdown(!showBreakdown)} aria-expanded={showBreakdown}>{showBreakdown ? "Hide" : "Show"} {breakdownTitle}</button>
        <div className={`${showBreakdown ? "block" : "hidden"} mt-2 lg:mt-0 lg:block`}><ScopedReportChart compact title={breakdownTitle} categoryColors={isBaptism ? ["#5D94E8", HOLY_GHOST_COLOR] : undefined} horizontal money={isMoney} moneyScale={isMoney?"absolute":"relative"} labels={breakdownLabels}
          series={breakdownSeries(id)} branches={branches.map(branch => ({ ...branch, labels: breakdownLabels, series: loadBranchSummary ? [] : breakdownSeries(branch.id) }))}
          loadBranchAction={loadBranchSummary && (async branch => ({ labels: breakdownLabels, series: breakdownSeries(null, await loadBranchSummary(branch)) }))}
          emptyMessage="No records for this period." /></div>
      </div>
    </div>
  </section>;
}

function ModuleComparison({current,previous,context,label}:{current:Value;previous:Value;context?:string;label:string}){
 const ticker=contributionTicker(current,previous),Icon=ticker.direction==="up"?ArrowUpRight:ticker.direction==="down"?ArrowDownRight:ArrowRight;
 return <p title={context?`Compared with ${context}`:undefined} aria-label={`${label} comparison: ${ticker.percent?`${ticker.direction} ${ticker.percent} ${ticker.label}`:ticker.label}`} className={`mt-2 flex items-center gap-1.5 text-sm font-semibold ${ticker.direction==="up"?"text-emerald-700":ticker.direction==="down"?"text-rose-700":"text-slate-500"}`}><Icon aria-hidden="true" className="h-4 w-4 shrink-0"/>{ticker.percent?`${ticker.percent} ${ticker.label}`:ticker.label}</p>;
}
