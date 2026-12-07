export const PORTAL_BRANCH_COOKIE = "upc-portal-branch";
export type PortalBranchOption = { id: string; name: string; isActive: boolean };

export function resolvePortalBranch(cookie: string | undefined, userId: string, branches: readonly PortalBranchOption[]) {
  try {
    const saved = JSON.parse(cookie ?? "null");
    return saved?.userId === userId && typeof saved.branchId === "string" && branches.some(branch => branch.id === saved.branchId) ? saved.branchId as string : null;
  } catch { return null; }
}

export function portalBranchSwitchUrl(href: string) {
  const url = new URL(href,"http://portal.invalid");
  for (const key of ["branch","page","view.page","view.currentPage","view.branchFilter"]) url.searchParams.delete(key);
  const filters = url.searchParams.get("view.filters");
  if (filters) {
    try { const value=JSON.parse(filters);if(value && typeof value === "object") {value.branch="";url.searchParams.set("view.filters",JSON.stringify(value));} } catch { url.searchParams.delete("view.filters"); }
  }
  // Old return paths must not restore a conflicting branch or page after switching.
  url.searchParams.delete("returnTo");
  return url.pathname+url.search;
}

export function portalPageName(pathname: string) {
  const nested:Record<string,string>={"/portal/administration/imports":"Historical Imports","/portal/administration/exports":"Data Exports","/portal/administration/logs":"System Activity"};
  if(nested[pathname])return nested[pathname];
  const names: Record<string,string> = {reports:"Dashboard",services:"Services",attendance:"Attendance",members:"Members",migrations:"Migrations",inactivity:"Inactivity Monitoring","follow-ups":"Follow-ups",contributions:"Contributions",baptisms:"Baptisms",accounts:"Accounts",administration:"Administration",profile:"My Profiles",account:"My Account"};
  return names[pathname.split("/")[2]] ?? "UPC Connect";
}

const routeHeadings: Record<string, [title: string, back?: string, backLabel?: string]> = {
  "follow-ups": ["Member Care"],
  "inactivity": ["Member Care"],
  "attendance": ["Services"],
  "members/new": ["New Member", "members"],
  "members/invite": ["Connect Members to Account", "members"],
  "members/migrations": ["Migration Records"],
  "migrations": ["Migrations"],
  "members/:id": ["Member Records", "members"],
  "members/:id/edit": ["Edit Church Information", "members/:id", "Member Records"],
  "members/:id/migrations": ["Member Migration History"],
  "services/new": ["New Service", "services"],
  "services/history": ["Services"],
  "services/:id": ["Service Details", "services"],
  "services/:id/edit": ["Edit Service", "services"],
  "services/:id/attendance": ["Record Attendance", "services/:id", "Service Details"],
  "services/:id/contributions": ["Record Contributions", "services/:id", "Service Details"],
  "attendance/:id": ["Service Attendance", "attendance"],
  "attendance/:id/scan": ["QR Attendance Scanner", "services/:id/attendance", "Service Attendance"],
  "attendance/member/:id": ["Member Attendance History"],
  "baptisms/new": ["Record Baptism", "baptisms"],
  "baptisms/:id/edit": ["Edit Baptism", "baptisms"],
  "baptisms/member/:id": ["Member Baptism Records"],
  "contributions/new": ["Record Contribution", "contributions"],
  "contributions/:id/edit": ["Edit Contribution", "contributions"],
  "contributions/member/:id": ["Member Contribution History"],
  "follow-ups/new": ["Record Follow-up", "follow-ups"],
  "follow-ups/:id/edit": ["Edit Follow-up", "follow-ups"],
  "follow-ups/member/:id": ["Follow-up History"],
  "accounts/members": ["Member Accounts"],
  "accounts/staff": ["Staff Accounts"],
  "accounts/staff/new": ["New Staff Account", "accounts/staff", "Staff Accounts"],
  "accounts/staff/:id": ["Staff Account", "accounts/staff", "Staff Accounts"],
  "accounts/:id": ["Account Details", "accounts"],
  "administration/landing-page": ["Landing Page", "administration"],
  "administration/imports": ["Historical Imports", "administration"],
  "administration/exports": ["Data Exports", "administration"],
  "administration/logs": ["System Activity", "administration"],
  "administration/branches": ["Church Branches", "administration"],
  "administration/branches/new": ["Add Branch", "administration/branches", "Church Branches"],
  "administration/branches/:id/edit": ["Edit Church Branch", "administration/branches", "Church Branches"],
  "administration/departments": ["Church Departments", "administration"],
  "administration/departments/new": ["Add Department", "administration/departments", "Church Departments"],
  "administration/departments/:id/edit": ["Edit Department", "administration/departments", "Church Departments"],
  "administration/service-types": ["Service Types", "administration"],
  "administration/service-types/new": ["Add Service Type", "administration/service-types", "Service Types"],
  "administration/service-types/:id/edit": ["Edit Service Type", "administration/service-types", "Service Types"],
  "administration/profile-fields": ["Profile Fields", "administration"],
  "administration/roles": ["Roles & Permissions", "administration"],
  "administration/roles/new": ["Add Role", "administration/roles", "Roles & Permissions"],
  "administration/roles/:id/members": ["Role Assignments", "administration/roles", "Roles & Permissions"],
  "administration/roles/:id": ["Role Details", "administration/roles", "Roles & Permissions"],
  "profile/:id": ["My Profile", "profile"],
  "profile/:id/edit": ["Edit Profile", "profile/:id", "My Profile"],
  "reports/migrations": ["Member Migration"],
};

/** Supply a title before the page registers its data-dependent heading. */
export function portalRouteHeading(pathname: string) {
  const route = pathname.replace(/^\/portal\/?|\/$/g, "");
  const segments = route.split("/");
  const dynamic = Object.keys(routeHeadings).find(pattern => {
    const parts = pattern.split("/");
    return parts.length === segments.length && parts.every((part, index) => part === segments[index] || (part === ":id" && Boolean(segments[index])));
  });
  const [title, back, label] = routeHeadings[route] ?? (dynamic ? routeHeadings[dynamic] : [portalPageName(pathname)]);
  const idIndex = dynamic?.split("/").indexOf(":id") ?? -1;
  const backHref = back ? `/portal/${back.replace(":id", segments[idIndex] ?? "")}` : undefined;
  return { title, backHref, backLabel: backHref ? `Back to ${label ?? portalPageName(backHref)}` : "Back" };
}
