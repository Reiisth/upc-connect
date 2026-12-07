"use server";

import { revalidatePath, updateTag } from "next/cache";
import { normalizeFacebookLivestreamUrl } from "@/lib/facebook-links";
import { PUBLIC_SITE_SETTINGS_TAG } from "@/lib/public-site-settings";
import { createAdminClient } from "@/lib/supabase/admin";
import { requireLandingPageAdmin } from "./access";

type State = { error?: string; message?: string };

export async function saveLivestreamLink(_state: State, formData: FormData): Promise<State> {
  await requireLandingPageAdmin();
  const value = formData.get("facebookLivestream");
  if (typeof value !== "string") return { error: "Enter a Facebook livestream link or leave it blank." };

  let url: string | null;
  try {
    url = normalizeFacebookLivestreamUrl(value);
  } catch (error) {
    return { error: error instanceof Error ? error.message : "Enter a valid Facebook livestream link." };
  }

  const { error } = await createAdminClient().from("public_site_settings")
    .upsert({ singleton: true, facebook_livestream_url: url }, { onConflict: "singleton" });
  if (error) return { error: "The livestream link could not be saved. Try again." };

  updateTag(PUBLIC_SITE_SETTINGS_TAG);
  revalidatePath("/");
  revalidatePath("/portal/administration/landing-page");
  return { message: url ? "Livestream link published." : "Livestream link removed." };
}
