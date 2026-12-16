import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";
import { resolveAnalyticsDateRange, validAnalyticsDate } from "@/lib/analytics/date-range";
import { manilaDate } from "@/lib/inactivity/calculate";
import { cutoffDate } from "@/lib/records-cutoff";
import type { ModuleSummary, ModuleKind } from "@/components/module-summary";

export function moduleSummaryDates(module: ModuleKind, range?: { from: string; to: string }) {
  let to = cutoffDate(manilaDate(new Date()));
  const end = new Date(`${to.slice(0,7)}-01T00:00:00Z`);
  end.setUTCMonth(end.getUTCMonth() - (module === "baptisms" ? 11 : 5));
  let from = end.toISOString().slice(0,10);
  if(range){({from,to}=resolveAnalyticsDateRange({preset:"custom",...range}));}
  const duration=Date.parse(`${to}T00:00:00Z`)-Date.parse(`${from}T00:00:00Z`)+86400000;
  const previousTo=new Date(Date.parse(`${from}T00:00:00Z`)-86400000).toISOString().slice(0,10);
  const previousFrom=new Date(Date.parse(`${from}T00:00:00Z`)-duration).toISOString().slice(0,10);
  return { from, to, previousFrom, previousTo };
}

/** Call only after module view permission and branch scope have been resolved. */
export async function loadModuleSummary(admin: ReturnType<typeof createAdminClient>, module: ModuleKind, branchIds: string[], range?: {from:string;to:string}): Promise<ModuleSummary> {
  const { from, to, previousFrom, previousTo } = moduleSummaryDates(module, range);
  if (!branchIds.length) return { module, from, to, totals: [], trend: [], breakdown: [] };
  const compare = module === "contributions" || module === "baptisms";
  const [current, previous] = await Promise.all([
    admin.rpc(module==="baptisms"?"get_baptism_module_summary":"get_module_summary", {...(module==="baptisms"?{}:{p_module:module}),p_branch_ids: branchIds, p_from: from, p_to: to}),
    compare && validAnalyticsDate(previousFrom) && validAnalyticsDate(previousTo)
      ? admin.rpc("get_module_summary",{p_module:module,p_branch_ids:branchIds,p_from:previousFrom,p_to:previousTo})
      : Promise.resolve({data:{totals:[]},error:null}),
  ]);
  if (current.error) throw new Error("Unable to load module summary.");
  if (previous.error) throw new Error("Unable to load module comparison.");
  const comparison = compare ? {from:previousFrom,to:previousTo,totals:previous.data.totals} : undefined;
  return { ...current.data, module, from, to, comparison } as ModuleSummary;
}
