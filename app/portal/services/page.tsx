import { selectPortalBranches } from "@/lib/portal-branch-server";
import { cacheLife, cacheTag } from "next/cache";
import Loading from "./loading";
import { loadServiceCreators } from "./creators";
import { effectiveStoredServiceStatus } from "@/app/portal/services/lifecycle";
import Link from "@/components/ui/intent-link";
import { Suspense } from "react";
import { CalendarDays, Plus } from "lucide-react";

import { Button } from "@/components/ui/button";

import { EmptyState } from "@/components/ui/empty-state";
import { PageContainer } from "@/components/ui/page-container";
import { PageHeader } from "@/components/ui/page-header";

import { hasPermission } from "@/lib/permissions";
import { createAdminClient } from "@/lib/supabase/admin";
import { readAllPages } from "@/lib/supabase/read-all-pages";

import {
  getAccessibleActiveBranches,
  requireServicesPermission,
} from "./access";
import ServicesTable from "./ServicesTable";
import type { ServiceBranch, ServiceRecord } from "./types";

type ServiceRow = {
  id: string;
  name: string;
  service_type: string;
  service_date: string;
  start_time: string | null;
  ended_at: string | null;
  status: string;
  church_branch_id: string;
  notes: string | null;
  present_count?: number | null;
};

export default function ServicesPage() {
  return (
    <Suspense fallback={<Loading />}>
      <ServicesContent />
    </Suspense>
  );
}

async function ServicesContent() {
  "use cache: private";
  cacheLife({ stale: 30 });
  cacheTag("portal:services");
  const access = await requireServicesPermission("services.view");
  const admin = createAdminClient();
  const branches = await selectPortalBranches(await getAccessibleActiveBranches(
    access,
    admin,
  ));
  const branchIds = branches.map((branch) => branch.id);
  const canViewAttendance = hasPermission(access.permissions, "attendance.view");
  const labelsPromise = Promise.resolve(admin.from("service_types").select("key,name,is_active").order("name"));

  let rows: ServiceRow[] = [];

  if (branchIds.length > 0) {
    rows = await readAllPages((from, to) => admin
      .from("services")
      .select(canViewAttendance
        ? "id, name, service_type, service_date, start_time, ended_at, status, church_branch_id, notes, present_count"
        : "id, name, service_type, service_date, start_time, ended_at, status, church_branch_id, notes")
      .in("church_branch_id", branchIds)
      .order("service_date", { ascending: false })
      .order("start_time", { ascending: false }).order("id")
      .range(from, to).overrideTypes<ServiceRow[], { merge: false }>());
  }

  const creatorsPromise = loadServiceCreators(admin, rows.filter(row => row.status === "completed").map(row => row.id), branchIds)
    .catch((error: unknown) => {
      console.error("Unable to load service creators.", error);
      return new Map<string, string>();
    });
  const liveCounts = new Map<string, number>();
  const liveIds = canViewAttendance ? rows.filter(row => row.status !== "completed" &&
    effectiveStoredServiceStatus(row) !== "scheduled").map(row => row.id) : [];
  for (let offset = 0; offset < liveIds.length; offset += 100) {
    const { data, error } = await admin.from("services").select("id,present:attendance_records(count)")
      .in("church_branch_id", branchIds).in("id", liveIds.slice(offset, offset + 100))
      .eq("present.attendance_status", "present");
    if (error) throw new Error("Unable to load live attendance counts.");
    for (const row of data ?? []) liveCounts.set(row.id, row.present[0]?.count ?? 0);
  }

  const branchMap = new Map(
    branches.map((branch) => [
      branch.id,
      {
        id: branch.id,
        name: branch.name,
        code: branch.code,
        isActive: branch.isActive,
      } satisfies ServiceBranch,
    ]),
  );

  const creators = await creatorsPromise;
  const services: ServiceRecord[] = rows.map((service) => ({
    id: service.id,
    name: service.name,
    serviceType: service.service_type as ServiceRecord["serviceType"],
    serviceDate: service.service_date,
    startTime: service.start_time,
    endedAt: service.ended_at,
    createdByName: creators.get(service.id),
    status: effectiveStoredServiceStatus(service),
    churchBranchId: service.church_branch_id,
    notes: service.notes,
    branch: branchMap.get(service.church_branch_id) ?? null,
    presentCount: canViewAttendance ? service.present_count ?? liveCounts.get(service.id) : undefined,
  }));
  const { data: serviceTypeRows, error: serviceTypeError } = await labelsPromise;
  if (serviceTypeError) throw new Error("Unable to load service type labels.");
  const serviceTypes = (serviceTypeRows ?? []).map((row) => ({ key: row.key, name: row.name, isActive: row.is_active }));
  const serviceTypeNames = Object.fromEntries(serviceTypes.map((type) => [type.key, type.name]));

  const canCreate = hasPermission(
    access.permissions,
    "services.create",
  );
  const canUpdate = hasPermission(
    access.permissions,
    "services.update",
  );

  return (
    <PageContainer>
      <PageHeader title="Services" inTopBar />

      {branches.length === 0 ? (
        <EmptyState
          icon={<CalendarDays className="h-5 w-5" />}
          title="No active branch access"
          description="There are no active church branches available for your account, so services cannot be displayed."
        />
      ) : (
        <ServicesTable actions={canCreate ? (
            <Button asChild>
              <Link preserveContext href="/portal/services/new">
                <Plus />
                New Service
              </Link>
            </Button>
          ) : undefined}
          services={services}
          serviceTypes={serviceTypes}
          serviceTypeNames={serviceTypeNames}
          branches={branches}
          canEdit={canUpdate}
          canDelete={hasPermission(access.permissions, "services.delete")}
          canManageAttendance={canViewAttendance}
          canRecordAttendance={hasPermission(access.permissions, "attendance.record")}
        />
      )}
    </PageContainer>
  );
}
