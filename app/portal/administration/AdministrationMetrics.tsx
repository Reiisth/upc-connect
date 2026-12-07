import "server-only";

import { Building2, CalendarDays, Network, ShieldCheck } from "lucide-react";
import { ListMetricCard } from "@/components/ui/list-metric-card";
import { createAdminClient } from "@/lib/supabase/admin";
import { getPortalBranchContext } from "@/lib/portal-branch-server";
import { hasPermission, type PermissionKey } from "@/lib/permissions";

const metrics = [
  { label: "Active Branches", icon: Building2, permissions: ["branches.view"], table: "church_branches" },
  { label: "Active Departments", icon: Network, permissions: ["departments.view", "departments.manage"], table: "departments" },
  { label: "Active Service Types", icon: CalendarDays, permissions: ["service_types.view", "service_types.manage"], table: "service_types" },
  { label: "Active Roles", icon: ShieldCheck, permissions: ["roles.view"], table: "roles" },
] as const satisfies readonly { label: string; icon: typeof Building2; permissions: readonly PermissionKey[]; table: string }[];

export function administrationMetricsFor(permissions: readonly PermissionKey[]) {
  return metrics.filter(metric => metric.permissions.some(permission => hasPermission(permissions, permission)));
}

export async function AdministrationMetrics({ metrics }: { metrics: ReturnType<typeof administrationMetricsFor> }) {
  const admin = createAdminClient();
  const values = await Promise.allSettled(metrics.map(async metric => {
    if (metric.table === "church_branches") {
      const { branches } = await getPortalBranchContext();
      return branches.filter(branch => branch.isActive).length;
    }
    const { count, error } = await admin.from(metric.table)
      .select("*", { count: "exact", head: true }).eq("is_active", true);
    if (error || count === null) throw new Error("Metric unavailable.");
    return count;
  }));

  return (
    <section aria-label="Administration metrics" className="grid grid-cols-2 gap-3 lg:grid-cols-4">
      {metrics.map(({ label, icon: Icon }, index) => {
        const result = values[index];
        return <ListMetricCard key={label} label={label} icon={<Icon />} featured={index === 0}
          value={result.status === "fulfilled" ? result.value : <span aria-label="Unavailable">?</span>} />;
      })}
    </section>
  );
}
