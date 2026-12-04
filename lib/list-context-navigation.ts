/** A generic Back/Cancel link can restore filters only for its existing destination. */
export function listContextReturnHref(fallback: string, search: string) {
  const candidate = new URLSearchParams(search).get("returnTo");
  return safeListReturnHref(fallback, candidate);
}

export function safeListReturnHref(fallback: string, candidate: unknown) {
  if (typeof candidate !== "string") return fallback;
  if (!candidate || candidate.length > 8000 || /[\\\r\n#]/.test(candidate)) return fallback;
  if (!candidate.startsWith("/portal/") || candidate.split("?")[0] !== fallback.split("?")[0]) return fallback;
  return candidate;
}

/** Accept literal portal routes and keep their query string intact. */
export function portalReturnHref(candidate: unknown, currentPath: string) {
  if (typeof candidate !== "string" || candidate.length > 8000 || /[\u0000-\u001f\\#]/.test(candidate)) return undefined;
  const path = candidate.split("?")[0];
  if (!/^\/portal(?:\/[a-zA-Z0-9_-]+)*$/.test(path) || path === currentPath.replace(/\/$/, "")) return undefined;
  const memberId = /^\/portal\/members\/([a-zA-Z0-9_-]+)$/.exec(currentPath)?.[1];
  if (memberId && (path === `/portal/members/${memberId}/migrations` ||
    /^\/portal\/(?:attendance|baptisms|contributions|follow-ups)\/member\//.test(path) && path.endsWith(`/${memberId}`))) return undefined;
  return candidate;
}
