import "server-only";
import type { createAdminClient } from "@/lib/supabase/admin";
import { readAllPages } from "@/lib/supabase/read-all-pages";

type CreationEvent = {
  entity_id: string | null;
  actor_id: string | null;
  actor: { display_name: string | null } | null;
};

/** Resolve genuine creation events for services already authorized by the caller. */
export async function loadServiceCreators(admin: ReturnType<typeof createAdminClient>, serviceIds: string[], branchIds: string[]) {
  if (!serviceIds.length || !branchIds.length) return {};
  const authorized = new Set(serviceIds);
  const events = await readAllPages((from, to) => admin.from("system_activity")
    .select("entity_id,actor_id,actor:profiles!system_activity_actor_id_fkey(display_name)")
    .eq("resource", "services").eq("action", "record.created").eq("source", "database")
    .in("branch_id", branchIds).order("id").range(from, to).overrideTypes<CreationEvent[], { merge: false }>());

  const creators = new Map<string, CreationEvent | null>();
  for (const event of events) {
    const serviceId = event.entity_id;
    if (!serviceId || !authorized.has(serviceId)) continue;
    if (!creators.has(serviceId)) creators.set(serviceId, event);
    else if (creators.get(serviceId)?.actor_id !== event.actor_id) creators.set(serviceId, null);
  }

  return Object.fromEntries([...creators].flatMap(([serviceId, event]) => {
    const name = event?.actor_id ? event.actor?.display_name?.trim() : undefined;
    return name ? [[serviceId, name] as const] : [];
  }));
}
