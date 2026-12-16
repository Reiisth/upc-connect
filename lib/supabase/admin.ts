import "server-only";

import { createClient } from "@supabase/supabase-js";
import { withRecordsCutoff } from "./cutoff-fetch";

export function createAdminClient(options: { respectRecordsCutoff?: boolean } = {}) {
  const localInternalUrl = process.env.NODE_ENV === "development"
    ? process.env.UPC_LOCAL_INTERNAL_SUPABASE_URL
    : undefined;
  if (localInternalUrl) {
    const parsed = new URL(localInternalUrl);
    if (!["http:", "https:"].includes(parsed.protocol) ||
        !["127.0.0.1", "localhost", "[::1]"].includes(parsed.hostname) ||
        parsed.username || parsed.password || parsed.pathname !== "/" || parsed.search || parsed.hash) {
      throw new Error("Local privileged Supabase URL must use loopback.");
    }
  }
  const supabaseUrl = localInternalUrl || process.env.NEXT_PUBLIC_SUPABASE_URL;
  const supabaseSecretKey = process.env.SUPABASE_SECRET_KEY;

  if (!supabaseUrl) {
    throw new Error("Missing NEXT_PUBLIC_SUPABASE_URL");
  }

  if (!supabaseSecretKey) {
    throw new Error("Missing SUPABASE_SECRET_KEY");
  }

  const actorFetch: typeof fetch = async (input, init) => {
      const method=(init?.method ?? (input instanceof Request ? input.method : "GET")).toUpperCase();
      if (["POST","PATCH","PUT","DELETE"].includes(method)) {
        // Attribute privileged app writes to the authenticated request actor.
        // Auth uses the public SSR client, so this does not recurse into admin.
        const { getCurrentUser } = await import("@/lib/auth");
        const actor=await getCurrentUser();
        const headers=new Headers(init?.headers ?? (input instanceof Request ? input.headers : undefined));
        headers.delete("x-upc-actor");
        if (actor) headers.set("x-upc-actor",actor.id);
        return fetch(input,{...init,headers});
      }
      return fetch(input,init);
    };
  return createClient(supabaseUrl, supabaseSecretKey, {
    global: { fetch: options.respectRecordsCutoff === false ? actorFetch : withRecordsCutoff(actorFetch) },
    auth: {
      autoRefreshToken: false,
      persistSession: false,
      detectSessionInUrl: false,
    },
  });
}
