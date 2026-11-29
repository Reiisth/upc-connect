import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";

export async function recordSystemActivity(actorId: string, branchIds: string[], action: "page.opened" | "data.exported" | "account.signed_in" | "account.signed_out", resource: string, details: Record<string,string|number|null> = {}) {
  const {error}=await createAdminClient().rpc("append_system_activity",{p_actor_id:actorId,p_branch_ids:branchIds,p_action:action,p_resource:resource,p_details:details});
  if(error) throw new Error("System activity could not be recorded.");
}
