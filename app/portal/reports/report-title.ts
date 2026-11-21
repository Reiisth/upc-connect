import { formatReportDate } from "@/app/portal/reports/presentation";
import type { DecisionSupportResult } from "@/lib/ai/types";

type ReportContext = Pick<Extract<DecisionSupportResult, { ok: true }>, "reportingContext" | "branchLabels">;

/** The same factual title is used for saved rows, inline results and printed reports. */
export function reportDocumentTitle({ reportingContext, branchLabels }: ReportContext): string {
  const branch = branchLabels.length === 1 ? branchLabels[0].displayName : "All branches";
  return `${branch} · ${formatReportDate(reportingContext.dateRange.from)} – ${formatReportDate(reportingContext.dateRange.to)}`;
}
