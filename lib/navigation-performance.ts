export function portalFreshness(pathname: string): number {
  if (/^\/portal\/administration(?:\/|$)/.test(pathname)) return 300_000;
  if (/^\/portal\/(members|profile|account)(?:\/|$)/.test(pathname)) return 120_000;
  return 30_000;
}
/** Keep live screens current without polling every expensive or static view. */
export function portalBackgroundFreshness(pathname: string): number | null {
  if (/^\/portal\/(attendance|services)(?:\/|$)/.test(pathname)) return 30_000;
  if (/^\/portal\/reports(?:\/|$)/.test(pathname)) return 120_000;
  return null;
}
export function permitBackgroundPrefetch(connection?: {saveData?: boolean; effectiveType?: string}) {
  return !connection?.saveData && !["slow-2g", "2g"].includes(connection?.effectiveType ?? "");
}
export function initialPortalPrefetch(routes: readonly string[], current: string) {
  return ["/portal/account", "/portal/profile", "/portal/members", "/portal/services"]
    .filter(route => routes.includes(route) && route !== current).slice(0, 2);
}
