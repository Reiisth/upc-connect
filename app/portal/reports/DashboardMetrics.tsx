import { AnimatedNumber } from "@/components/ui/animated-number";
import { Card } from "@/components/ui/card";
import ReportComparisonTicker, { type ReportComparison } from "./ReportComparisonTicker";
import ReportMoneyMetric from "./ReportMoneyMetric";
import { dashboardMetricCard, dashboardMetricGrid } from "./dashboard-layout";

type Metric = {
  label: string;
  value: string;
  money?: boolean;
  detail?: { value: string; label: string };
  animate?: boolean;
  breakdown?: { label: string; value: string }[];
};

export default function DashboardMetrics({ items, comparisons = {} }: {
  items: Metric[];
  comparisons?: Record<string, ReportComparison>;
}) {
  const columns = items.length === 3 || items.length === 6 ? "xl:grid-cols-3" : "xl:grid-cols-4";
  const figure = "min-w-0 text-xl font-semibold tracking-tight tabular-nums text-[#203264] sm:text-2xl";
  return (
    <dl className={`${dashboardMetricGrid} ${columns}`}>
      {items.map(item => (
        <Card key={item.label} className={dashboardMetricCard}>
          <dt className="col-span-full break-words text-sm font-medium text-slate-600">{item.label}</dt>
            {item.breakdown ? <dd className="col-span-full min-w-0 pt-1"><dl className="space-y-2">
              {item.breakdown.map(row => <div key={row.label} className="grid min-w-0 grid-cols-[auto_minmax(0,1fr)] items-center gap-3">
                <dt className="text-sm text-slate-600">{row.label}</dt>
                {row.value === "Unavailable" ? <dd className="text-right text-sm text-slate-500">Unavailable</dd>
                  : <ReportMoneyMetric as="dd" value={row.value} className="text-right text-base font-semibold tabular-nums text-[#203264] sm:text-lg" />}
              </div>)}
            </dl></dd> : item.money && item.value !== "Unavailable"
              ? <ReportMoneyMetric as="dd" className={figure} value={item.value} />
              : item.animate === false
                ? <dd title={item.value} className={`line-clamp-2 break-words ${figure}`}>{item.value}</dd>
                : <AnimatedNumber as="dd" className={`break-words ${figure}`} value={item.value} />}
            {item.detail && <dd aria-label={`${item.detail.value} ${item.detail.label}`} className="min-w-0 tabular-nums lg:max-w-28 lg:text-right"><AnimatedNumber className="block text-base font-semibold text-[#203264]" value={item.detail.value} /><span className="mt-0.5 block text-xs leading-tight text-slate-500">{item.detail.label}</span></dd>}
            {comparisons[item.label] && <dd className="min-w-0 lg:max-w-28"><ReportComparisonTicker comparison={comparisons[item.label]} className="mt-0 text-base lg:justify-end lg:text-right" /></dd>}
        </Card>
      ))}
    </dl>
  );
}
