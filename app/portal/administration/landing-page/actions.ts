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

export async function saveLandingPageMessages(_state: State, formData: FormData): Promise<State> {
  await requireLandingPageAdmin();
  const announcement = formData.get("announcement");
  const announcementSubject = formData.get("announcementSubject");
  const dailyMessage = formData.get("dailyMessage");
  const dailyReference = formData.get("dailyReference");
  if (typeof announcement !== "string" || typeof announcementSubject !== "string" || typeof dailyMessage !== "string" || typeof dailyReference !== "string") {
    return { error: "Enter the landing page content or leave the fields blank." };
  }

  if (announcement.trim().length > 2000 || announcementSubject.trim().length > 160 || dailyMessage.trim().length > 1000 || dailyReference.trim().length > 120) {
    return { error: "The announcement, daily message, or reference exceeds its character limit." };
  }
  if (announcementSubject.trim() && !announcement.trim()) {
    return { error: "Enter the announcement content to publish its subject." };
  }
  if (dailyReference.trim() && !dailyMessage.trim()) {
    return { error: "Enter a daily message to publish its scripture reference." };
  }

  const { error } = await createAdminClient().from("public_site_settings").upsert({
    singleton: true,
    announcement: announcement.trim() || null,
    announcement_subject: announcementSubject.trim() || null,
    daily_message: dailyMessage.trim() || null,
    daily_reference: dailyReference.trim() || null,
  }, { onConflict: "singleton" });
  if (error) return { error: "The landing page content could not be saved. Try again." };

  updateTag(PUBLIC_SITE_SETTINGS_TAG);
  revalidatePath("/");
  revalidatePath("/portal/administration/landing-page");
  return { message: "Landing page content updated." };
}
