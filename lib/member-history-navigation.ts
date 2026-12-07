import { portalReturnHref } from "./list-context-navigation";
import { portalRouteHeading } from "./portal-branch";

const historySources = {
  attendance: ["/portal/attendance", "Back to Attendance"],
  baptisms: ["/portal/baptisms", "Back to Baptisms"],
  contributions: ["/portal/contributions", "Back to Contributions"],
  "follow-ups": ["/portal/follow-ups", "Back to Follow-ups"],
  migrations: ["/portal/migrations", "Back to Migrations"],
} as const;

export type MemberHistoryTab = keyof typeof historySources;

export function memberRecordsNavigation(memberId: string, tab: MemberHistoryTab | undefined, returnTo: unknown) {
  const [fallback, label] = tab ? historySources[tab] : ["/portal/members", "Back to Members"];
  const sourcePath = typeof returnTo === "string" ? returnTo.split("?")[0] : "";
  const legacyPaths = Object.keys(historySources).map(module => `/portal/${module}/member/${memberId}`);
  const source = sourcePath === `/portal/members/${memberId}` || legacyPaths.includes(sourcePath)
    ? undefined : returnTo;
  const navigation = memberHistoryNavigation(memberId, source, fallback, label);
  const contextual = portalReturnHref(source, `/portal/members/${memberId}`);
  if (!contextual || contextual === navigation.backHref) return navigation;
  return {
    ...navigation,
    backHref: contextual,
    backLabel: `Back to ${portalRouteHeading(contextual.split("?")[0]).title}`,
    pageHref: (page: number) => `?${new URLSearchParams({ page: String(page), returnTo: contextual })}`,
  };
}

export function memberRecordsHref(
  memberId: string,
  tab: MemberHistoryTab,
  query: { returnTo?: unknown; page?: unknown; sort?: unknown; saved?: unknown } = {},
) {
  const { backHref } = memberRecordsNavigation(memberId, tab, query.returnTo);
  const params = new URLSearchParams({ tab, returnTo: backHref });
  for (const key of ["page", "sort", "saved"] as const) {
    const value = query[key];
    if (typeof value === "string") params.set(key, value);
  }
  return `/portal/members/${encodeURIComponent(memberId)}?${params}`;
}

/** Only known portal entry points can become a history page's return link. */
export function memberHistoryNavigation(memberId: string, returnTo: unknown, fallbackHref: string, fallbackLabel: string) {
  const destinations: Record<string, string> = {
    "/portal/members": "Back to Members",
    "/portal/migrations": "Back to Migrations",
    "/portal/members/migrations": "Back to Migration Records",
    [`/portal/members/${memberId}`]: "Back to Member",
    [`/portal/follow-ups/member/${memberId}`]: "Back to Follow-up History",
    "/portal/attendance": "Back to Attendance",
    "/portal/contributions": "Back to Contributions",
    "/portal/baptisms": "Back to Baptisms",
    "/portal/follow-ups": "Back to Follow-ups",
    "/portal/inactivity": "Back to Inactivity Monitoring",
  };
  // Validate the literal pathname before URL normalization; retain the source's filters.
  const safe = typeof returnTo === "string" && returnTo.startsWith("/portal/") && !/[\\\r\n#]/.test(returnTo) && returnTo.length <= 8000;
  const path = safe ? returnTo.split("?")[0] : "";
  const servicePage = /^\/portal\/attendance\/[a-zA-Z0-9-]+$/.test(path);
  const valid = safe && (Object.hasOwn(destinations, path) || servicePage);
  const backHref = valid ? returnTo as string : fallbackHref;
  return {
    backHref,
    backLabel: valid ? (path === `/portal/members/${memberId}` && new URLSearchParams((backHref.split("?")[1] ?? "")).has("tab") ? "Back to Member Records" : destinations[path] ?? "Back to Service Attendance") : fallbackLabel,
    pageHref: (page: number) => `?${new URLSearchParams({ page: String(page), ...(valid ? { returnTo: backHref } : {}) })}`,
  };
}

