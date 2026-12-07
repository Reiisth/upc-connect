import {
  ArrowLeftRight,
  BarChart3,
  CalendarDays,
  ClipboardPen,
  Droplets,
  HandCoins,
  IdCardLanyard,
  Settings,
  UserRound,
  UserRoundCog,
  UsersRound,
} from "lucide-react";
import {
  hasAnyPermission,
  hasPermission,
  PERMISSION_KEYS,
  type PermissionKey,
} from "@/lib/permissions";
import ActiveNavigationLink from "./ActiveNavigationLink";
import MobileNavigation from "./MobileNavigation";

type Item = {
  label: string;
  href: string;
  requiredPermission?: PermissionKey;
  canView?: (permissions: readonly PermissionKey[]) => boolean;
  icon: React.ElementType;
};
type Group = { label: string; items: Item[] };
type PortalNavigationProps = {
  permissions: readonly PermissionKey[];
  variant: "desktop" | "mobile";
};

const groups: Group[] = [
  { label: "Overview", items: [
    { label: "Dashboard", href: "/portal/reports", icon: BarChart3, requiredPermission: "reports.view" },
  ] },
  { label: "People & Care", items: [
    { label: "Members", href: "/portal/members", icon: UsersRound, requiredPermission: "members.view" },
    { label: "Migrations", href: "/portal/migrations", icon: ArrowLeftRight, requiredPermission: "members.view" },
    { label: "Member Care", href: "/portal/follow-ups", icon: ClipboardPen,
      canView: permissions => hasAnyPermission(permissions, ["follow_ups.view", "inactivity.view"]) },
  ] },
  { label: "Services & Attendance", items: [
    { label: "Services", href: "/portal/services", icon: CalendarDays,
      canView: permissions => hasAnyPermission(permissions, ["services.view", "attendance.view"]) },
  ] },
  { label: "Church Records", items: [
    { label: "Baptisms", href: "/portal/baptisms", icon: Droplets, requiredPermission: "baptisms.view" },
    { label: "Contributions", href: "/portal/contributions", icon: HandCoins, requiredPermission: "contributions.view" },
  ] },
  { label: "Management", items: [
    { label: "Accounts", href: "/portal/accounts", icon: UserRoundCog,
      canView: (permissions) => hasAnyPermission(permissions, ["accounts.view", "accounts.manage_branch_access"]) },
    { label: "Administration", href: "/portal/administration", icon: Settings,
      canView: (permissions) => hasAnyPermission(permissions, ["administration.view", "administration.import_data", "administration.export_data", "administration.logs.view", "branches.view", "roles.view", "departments.view", "departments.manage", "service_types.view", "service_types.manage"]) },
  ] },
  { label: "Personal", items: [
    { label: "My Profiles", href: "/portal/profile", icon: IdCardLanyard, requiredPermission: "profile.view" },
    { label: "My Account", href: "/portal/account", icon: UserRound,
      canView: (permissions) => hasAnyPermission(permissions, PERMISSION_KEYS) },
  ] },
];

function itemIsVisible(item: Item, permissions: readonly PermissionKey[]) {
  return item.requiredPermission
    ? hasPermission(permissions, item.requiredPermission)
    : item.canView?.(permissions) ?? false;
}

function NavigationLink({ item }: { item: Item }) {
  const Icon = item.icon;
  return (
    <ActiveNavigationLink
      href={item.href}
      label={item.label}
      activePaths={item.label === "Member Care" ? ["/portal/follow-ups", "/portal/inactivity"]
        : item.label === "Services" ? ["/portal/services", "/portal/attendance"] : undefined}
      className="portal-nav-link flex min-h-11 items-center gap-2.5 rounded-lg px-3 py-2 md:min-h-9 text-sm font-medium transition focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#365FA6]"
      activeClassName="bg-[#EEF3FB] text-[#203264]"
      inactiveClassName="text-muted-foreground hover:bg-[#EEF3FB] hover:text-[#203264]"
    >
      <Icon className="h-5 w-5 shrink-0" aria-hidden="true" />
      <span className="portal-nav-label">{item.label}</span>
    </ActiveNavigationLink>
  );
}

function navigationHref(item: Item, permissions: readonly PermissionKey[]) {
  if (item.label === "Accounts") return hasPermission(permissions, "accounts.view") ? "/portal/accounts/members" : "/portal/accounts/staff";
  if (item.label === "Member Care" && !hasPermission(permissions, "follow_ups.view")) return "/portal/inactivity";
  if (item.label === "Services" && !hasPermission(permissions, "services.view")) return "/portal/attendance";
  return item.href;
}

export function getPortalNavigationRoutes(permissions: readonly PermissionKey[]) {
  return groups.flatMap(group => group.items).filter(item => itemIsVisible(item, permissions)).map(item =>
    navigationHref(item, permissions));
}

export default function PortalNavigation({ permissions, variant }: PortalNavigationProps) {
  const visibleGroups = groups.map((group) => ({
    ...group,
    items: group.items.filter(item => itemIsVisible(item, permissions)).map(item => ({ ...item, href: navigationHref(item, permissions) })),
  })).filter((group) => group.items.length > 0);

  if (variant === "mobile") {
    if (!visibleGroups.length) return null;
    return <MobileNavigation profilesShortcut={hasPermission(permissions, "profile.view") && (
      <ActiveNavigationLink href="/portal/profile" label="My Profiles"
        className="flex min-h-11 shrink-0 items-center gap-2 rounded-full px-3 text-sm font-semibold focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#365FA6]"
        activeClassName="bg-[#DCEAFE] text-[#203264]" inactiveClassName="bg-[#F4F8FD] text-[#203264] hover:bg-[#EEF3FB]">
        <IdCardLanyard className="size-4" aria-hidden="true" /> My Profiles
      </ActiveNavigationLink>
    )} groups={visibleGroups.map(group => ({
      label: group.label,
      items: group.items.map(item => ({ href: item.href, link: <NavigationLink item={item} /> })),
    }))} />;
  }

  return (
    <nav aria-label="Primary navigation" className="flex-1 space-y-3 overflow-y-auto px-3 py-3">
      {visibleGroups.map((group) => (
        <section key={group.label} aria-label={group.label}>
          <h2 className="portal-nav-group-title px-3 pb-1.5 text-xs font-semibold uppercase tracking-wider text-slate-500">{group.label}</h2>
          <div className="space-y-1">
            {group.items.map((item) => <NavigationLink key={item.href} item={item} />)}
          </div>
        </section>
      ))}
    </nav>
  );
}
