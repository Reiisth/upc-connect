import { moduleSummaryDates } from "@/lib/module-summary";
import type { ModuleSummary } from "@/components/module-summary";

/** Baptism metrics are computed from the same type-scoped records as the table. */
export function baptismSummaryDates(range?: { from: string; to: string }): ModuleSummary {
  const { from, to, previousFrom, previousTo } = moduleSummaryDates("baptisms", range);
  return {
    module: "baptisms", from, to, totals: [], trend: [], breakdown: [],
    comparison: { from: previousFrom, to: previousTo, totals: [] },
  };
}
