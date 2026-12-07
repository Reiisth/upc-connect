export const CHURCH_FACEBOOK_URL = "https://www.facebook.com/UPCBatangasCityBauan";

const facebookHosts = new Set(["facebook.com", "www.facebook.com", "m.facebook.com", "web.facebook.com", "fb.watch"]);

export function normalizeFacebookLivestreamUrl(value: string): string | null {
  const trimmed = value.trim();
  if (!trimmed) return null;

  let url: URL;
  try {
    url = new URL(trimmed);
  } catch {
    throw new Error("Enter a valid Facebook livestream link.");
  }
  const facebookVideo = url.hostname === "fb.watch" ? url.pathname !== "/"
    : /(?:^|\/)(?:live|videos|watch|reels?|share)(?:\/|$)/i.test(url.pathname) || url.pathname === "/video.php";
  if (!facebookVideo || url.protocol !== "https:" || !facebookHosts.has(url.hostname) ||
    url.username || url.password || url.port || url.pathname === "/" || url.href.length > 2048) {
    throw new Error("Enter an HTTPS link to a Facebook livestream or video.");
  }
  return url.href;
}
