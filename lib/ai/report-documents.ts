import { getPortalBranchId } from "@/lib/portal-branch-server";
import "server-only";
import { compareTableValues, type TableSort } from "@/lib/table-values";
import { reportDocumentTitle } from "@/app/portal/reports/report-title";
import { requirePermission } from "@/lib/permissions-server";
import { getAnalyticsBranchOptions } from "@/lib/analytics/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { validateDecisionSupportFilters } from "./filters";
import type { DecisionSupportResult } from "./types";

export type SavedReportResult = Extract<DecisionSupportResult, { ok: true }>;
export type ReportDocumentRow = { id: string; created_at: string; title: string };

async function context() {
  const { user } = await requirePermission("reports.view");
  const branches = await getAnalyticsBranchOptions();
  return { user, branches, admin: createAdminClient() };
}

/** Only call with the validated provider result produced in this server request. */
export async function saveReportDocument(result: SavedReportResult, filters: unknown) {
  const { user, branches, admin } = await context();
  const request = validateDecisionSupportFilters(filters);
  const selectedBranch = await getPortalBranchId();
  if (selectedBranch && request.branchId && selectedBranch !== request.branchId) throw new Error("Report branch has changed.");
  request.branchId = selectedBranch ?? request.branchId;
  const ids = branches.filter(branch => !request.branchId || branch.id === request.branchId).map(branch => branch.id);
  if (!ids.length || ids.length !== result.branchLabels.length || branches.filter(branch => ids.includes(branch.id)).some(branch => !result.branchLabels.some(label => label.displayName === branch.name))) throw new Error("Report scope changed before saving.");
  const description = reportDocumentTitle(result);
  const { data, error } = await admin.from("ai_report_documents").insert({
    created_by: user.id, branch_ids: ids, description, result,
  }).select("id").single();
  if (error || !data) throw new Error("Unable to save report document.");
  return data.id as string;
}

export async function listReportDocuments(page: number, sort?:TableSort) {
  if (!Number.isSafeInteger(page) || page < 1 || page > 100000) throw new Error("Invalid document page.");
  if(sort && (![0,1].includes(sort.column)||!["asc","desc"].includes(sort.direction)))throw new Error("Invalid document sort.");
  const { user, branches, admin } = await context();
  if (!branches.length) return { rows: [] as ReportDocumentRow[], total: 0 };
  const selectedBranch = await getPortalBranchId();
  let query = admin.from("ai_report_documents")
    .select("id, created_at, reporting_context:result->reportingContext, branch_labels:result->branchLabels", { count: "exact" })
    .eq("created_by", user.id).containedBy("branch_ids", branches.map(branch => branch.id));
  if (selectedBranch) query = query.contains("branch_ids",[selectedBranch]);
  type Metadata={id:string;created_at:string;reporting_context:SavedReportResult["reportingContext"];branch_labels:SavedReportResult["branchLabels"]};
  const mapRows=(rows:Metadata[]):ReportDocumentRow[]=>rows.map(row=>({id:row.id,created_at:row.created_at,title:reportDocumentTitle({reportingContext:row.reporting_context,branchLabels:row.branch_labels})}));
  if(sort?.column===0){
    // Older documents store prose in description; sort their factual metadata
    // titles rather than silently ordering by that legacy text.
    const metadata:Metadata[]=[];const ordered=query.order("id");
    for(let from=0;;from+=500){const {data,error}=await ordered.range(from,from+499);if(error)throw new Error("Saved reports could not be loaded.");metadata.push(...(data??[]) as unknown as Metadata[]);if(!data||data.length<500)break;}
    const rows=mapRows(metadata).sort((a,b)=>compareTableValues(a.title,b.title)*(sort.direction==='asc'?1:-1)||b.created_at.localeCompare(a.created_at)||a.id.localeCompare(b.id));
    return {rows:rows.slice((page-1)*5,page*5),total:rows.length};
  }
  const {data,error,count} = await query.order("created_at", { ascending: sort?.direction === "asc" }).order("id", { ascending: false }).range((page - 1) * 5, page * 5 - 1);
  if (error) throw new Error("Saved reports could not be loaded.");
  return {rows:mapRows((data??[]) as unknown as Metadata[]),total:count??0};
}

export async function getReportDocument(id: string) {
  const { user, branches, admin } = await context();
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id) || !branches.length) return null;
  const { data, error } = await admin.from("ai_report_documents").select("id, created_at, description, result")
    .eq("id", id).eq("created_by", user.id).containedBy("branch_ids", branches.map(branch => branch.id)).maybeSingle();
  if (error) throw new Error("Saved report could not be loaded.");
  return data ? { ...data, result: data.result as SavedReportResult } : null;
}
