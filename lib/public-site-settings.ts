import "server-only";

import { cacheLife, cacheTag } from "next/cache";
import { createAdminClient } from "@/lib/supabase/admin";
import { normalizeFacebookLivestreamUrl } from "@/lib/facebook-links";

export const PUBLIC_SITE_SETTINGS_TAG = "public-site-settings";

export async function readFacebookLivestreamUrl() {
  const { data, error } = await createAdminClient().from("public_site_settings")
    .select("facebook_livestream_url").eq("singleton", true).maybeSingle();
  if (error) throw new Error("Unable to load the landing page settings.");
  return normalizeFacebookLivestreamUrl(data?.facebook_livestream_url ?? "");
}

export async function getPublicFacebookLivestreamUrl() {
  "use cache";
  cacheLife("hours");
  cacheTag(PUBLIC_SITE_SETTINGS_TAG);

  try {
    return await readFacebookLivestreamUrl();
  } catch {
    return null;
  }
}

export async function readLandingPageMessages() {
  const { data, error } = await createAdminClient().from("public_site_settings")
    .select("announcement, announcement_subject, daily_message, daily_reference").eq("singleton", true).maybeSingle();
  if (error) throw new Error("Unable to load the landing page content.");
  return {
    announcement: data?.announcement ?? "",
    announcementSubject: data?.announcement_subject ?? "",
    dailyMessage: data?.daily_message ?? "",
    dailyReference: data?.daily_reference ?? "",
  };
}

export async function getPublicLandingPageMessages() {
  "use cache";
  cacheLife("hours");
  cacheTag(PUBLIC_SITE_SETTINGS_TAG);

  try {
    return await readLandingPageMessages();
  } catch {
    return null;
  }
}
