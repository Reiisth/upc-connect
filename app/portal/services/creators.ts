import "server-only";
import type { createAdminClient } from "@/lib/supabase/admin";
import { readAllPages } from "@/lib/supabase/read-all-pages";

/** Resolve only genuine creation events for services already authorized by the caller. */
export async function loadServiceCreators(admin: ReturnType<typeof createAdminClient>, serviceIds: string[], branchIds: string[]) {
  const creators = new Map<string, string | null>();
  for (let offset = 0; offset < serviceIds.length; offset += 100) {
    const events = await readAllPages((from, to) => admin.from("system_activity")
      .select("entity_id,actor_id").eq("resource", "services").eq("action", "record.created")
      .eq("source", "database").in("branch_id", branchIds)
      .in("entity_id", serviceIds.slice(offset, offset + 100)).order("id").range(from, to));
    for (const { entity_id: serviceId, actor_id: actorId } of events) {
      if (!serviceId) continue;
      if (!creators.has(serviceId)) creators.set(serviceId, actorId);
      else if (creators.get(serviceId) !== actorId) creators.set(serviceId, null);
    }
  }

  const actorIds = [...new Set([...creators.values()].filter((id): id is string => Boolean(id)))];
  const names = new Map<string, string>();
  for (let offset = 0; offset < actorIds.length; offset += 100) {
    const { data, error } = await admin.from("profiles").select("id,display_name").in("id", actorIds.slice(offset, offset + 100));
    if (error) throw new Error("Unable to load service creator names.");
    for (const profile of data ?? []) {
      if (profile.display_name?.trim()) names.set(profile.id, profile.display_name.trim());
    }
  }

  return new Map([...creators].flatMap(([serviceId, actorId]) => {
    const name = actorId ? names.get(actorId) : undefined;
    return name ? [[serviceId, name] as const] : [];
  }));
}
