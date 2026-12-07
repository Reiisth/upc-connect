import { Suspense } from "react";
import { Activity, ArrowUpRight, Building2, CalendarDays, Download, FileUp, Network, ShieldCheck, SlidersHorizontal, PanelsTopLeft } from "lucide-react";
import { hasPermission, type PermissionKey } from "@/lib/permissions";
import { getPortalBranchContext } from "@/lib/portal-branch-server";
import { getAdministrationHubPermissions } from "./access";
import { ClickableCard } from "@/components/ui/clickable-card";
import { standardCardPadding } from "@/components/ui/card";
import { PageHeader } from "@/components/ui/page-header";
import { PageContainer } from "@/components/ui/page-container";
import Loading from "./loading";
import { AdministrationMetrics, administrationMetricsFor } from "./AdministrationMetrics";
import { AdministrationMetricSkeleton } from "./AdministrationMetricSkeleton";

const groups = [
  {
    title: "Data & Activity",
    items: [
      { label: "Historical Imports", description: "Preview and import Excel or CSV records.", href: "/portal/administration/imports", icon: FileUp, permissions: ["administration.import_data"] },
      { label: "Data Exports", description: "Download branch records as Excel or CSV.", href: "/portal/administration/exports", icon: Download, permissions: ["administration.export_data"] },
      { label: "System Activity", description: "Review page activity and recorded changes.", href: "/portal/administration/logs", icon: Activity, permissions: ["administration.logs.view"] },
    ],
  },
  {
    title: "Church Setup",
    items: [
      { label: "Church Branches", description: "Manage branch details and availability.", href: "/portal/administration/branches", icon: Building2, permissions: ["branches.view"] },
      { label: "Church Departments", description: "Manage the church-wide department list.", href: "/portal/administration/departments", icon: Network, permissions: ["departments.view", "departments.manage"] },
      { label: "Service Types", description: "Manage service types and availability.", href: "/portal/administration/service-types", icon: CalendarDays, permissions: ["service_types.view", "service_types.manage"] },
    ],
  },
  {
    title: "Access & Profiles",
    items: [
      { label: "Roles & Permissions", description: "Manage roles and their permissions.", href: "/portal/administration/roles", icon: ShieldCheck, permissions: ["roles.view"] },
      { label: "Profile Fields", description: "Choose which fields appear on member profiles.", href: "/portal/administration/profile-fields", icon: SlidersHorizontal, permissions: ["administration.view"] },
    ],
  },
] satisfies { title: string; items: { label: string; description: string; href: string; icon: typeof Activity; permissions: PermissionKey[] }[] }[];

export default function AdministrationPage() {
  return <Suspense fallback={<Loading />}><Content /></Suspense>;
}

async function Content() {
  const permissions = await getAdministrationHubPermissions();
  const metrics = administrationMetricsFor(permissions);

  return (
    <PageContainer>
      <PageHeader variant="overview" title="Administration" />
      {metrics.length > 0 && <Suspense fallback={<AdministrationMetricSkeleton count={metrics.length} />}>
        <AdministrationMetrics metrics={metrics} />
      </Suspense>}
      <div className="space-y-6">
        {groups.map(group => {
          const items = group.items.filter(item => item.permissions.some(permission => hasPermission(permissions, permission)));
          if (items.length === 0) return null;

          return (
            <section key={group.title} aria-label={group.title} className="space-y-3">
              <h2 className="font-radio-canada text-base font-semibold text-[#203264]">{group.title}</h2>
              <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
                {items.map(item => (
                  <ClickableCard key={item.href} href={item.href}
                    className={`group flex h-full min-w-0 items-start gap-3 rounded-3xl shadow-sm ${standardCardPadding}`}>
                    <item.icon aria-hidden="true" className="mt-0.5 size-5 shrink-0 text-[#365FA6]" />
                    <div className="min-w-0 flex-1">
                      <h3 className="font-radio-canada text-base font-semibold leading-snug text-[#203264]">{item.label}</h3>
                      <p className="mt-1 text-sm leading-relaxed text-slate-600">{item.description}</p>
                    </div>
                    <ArrowUpRight aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-slate-400 transition-colors group-hover:text-[#365FA6]" />
                  </ClickableCard>
                ))}
              </div>
            </section>
          );
        })}
        {hasPermission(permissions, "administration.view") && <Suspense fallback={null}><PublicWebsiteSection /></Suspense>}
      </div>
    </PageContainer>
  );
}


async function PublicWebsiteSection() {
  if (!(await getPortalBranchContext()).scope.isSystemAdmin) return null;

  return <section aria-label="Public Website" className="space-y-3">
    <h2 className="font-radio-canada text-base font-semibold text-[#203264]">Public Website</h2>
    <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
      <ClickableCard href="/portal/administration/landing-page"
        className={`group flex items-start gap-3 rounded-3xl shadow-sm ${standardCardPadding}`}>
        <PanelsTopLeft className="mt-0.5 size-5 shrink-0 text-[#365FA6]" aria-hidden="true" />
        <div className="min-w-0 flex-1">
          <h3 className="font-radio-canada text-base font-semibold text-[#203264]">Landing Page</h3>
          <p className="mt-1 text-sm text-slate-600">Manage public announcements, the daily theme or Bible verse, and the Facebook livestream link.</p>
        </div>
        <ArrowUpRight className="mt-0.5 size-4 shrink-0 text-slate-400 group-hover:text-[#365FA6]" aria-hidden="true" />
      </ClickableCard>
    </div>
  </section>;
}
