import "server-only";
import { requirePermission } from "@/lib/permissions-server";
import { getPortalBranchContext } from "@/lib/portal-branch-server";
import { createAdminClient } from "@/lib/supabase/admin";
import type { ActivityFilters } from "./filters";
export type ActivityRecord={id:string;actor_id:string|null;branch_id:string|null;actor_name:string;branch_name:string|null;action:string;resource:string;entity_id:string|null;source:'application'|'database'|'sample';details:Record<string,unknown>;occurred_at:string;recorded_at:string};
export async function loadSystemActivity(filters:ActivityFilters):Promise<{rows:ActivityRecord[];total:number;page:number;pageSize:number}>{
 const access=await requirePermission('administration.logs.view'),context=await getPortalBranchContext();
 const selected=context.branchId??filters.branch;
 const ids=context.branches.filter(b=>!selected||b.id===selected).map(b=>b.id);
 if(selected && !ids.length)return {rows:[],total:0,page:1,pageSize:20};
 const {data,error}=await createAdminClient().rpc('get_system_activity_page',{p_actor_id:access.user.id,p_branch_ids:ids,p_include_global:context.scope.isSystemAdmin&&!selected,p_from:filters.from,p_to:filters.to,p_search:filters.search,p_source:filters.source,p_action:filters.action,p_page:filters.page,p_sort:filters.sort});
 if(error||!data||!Array.isArray(data.rows))throw new Error('System activity could not be loaded. Try again.');
 return data;
}
