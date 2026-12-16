import { cacheLife, cacheTag } from "next/cache";
import Loading from "./loading";
import { Suspense } from "react";
import Link from "@/components/ui/intent-link";
import { notFound } from "next/navigation";
import { CalendarDays, MapPin, Pencil } from "lucide-react";
import { BranchCard } from "@/components/ui/branch-card";
import { PageContainer } from "@/components/ui/page-container";
import { PageHeader } from "@/components/ui/page-header";
import { Card, CardContent, standardCardPadding } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { createAdminClient } from "@/lib/supabase/admin";
import { hasPermission } from "@/lib/permissions";
import { formatServiceDuration, serviceDurationMinutes } from "@/lib/service-formatting";
import { requireServicesPermission } from "../access";
import { effectiveStoredServiceStatus } from "../lifecycle";
import ServiceLifecycleActions from "../ServiceLifecycleActions";
import { DeleteServiceAction } from "../DeleteServiceAction";
import ServiceStatusIcon from "../ServiceStatusIcon";
import { formatServiceType } from "../types";
import { portalReturnHref } from "@/lib/list-context-navigation";
import { ServiceContributions } from "./ServiceContributions";
import { loadServiceAttendees, ServiceAttendees } from "./ServiceAttendees";
import { ServiceRecordsSummary } from "./ServiceRecordsLayout";
import { ServiceRecordsTabs } from "./ServiceRecordsTabs";

type Props = { params: Promise<{ serviceId: string }>; searchParams?: Promise<{ tab?: string; page?: string; search?: string; returnTo?: string }> };
export default function ServicePage(props: Props) {
  return <Suspense fallback={<Loading />}><Content {...props} /></Suspense>;
}

async function Content({ params, searchParams }: Props) {
  const [{ serviceId }, query] = await Promise.all([params, searchParams]);
  return CachedContent(serviceId, query);
}

async function CachedContent(serviceId: string, queryParams?: Awaited<Props["searchParams"]>) {
  "use cache: private";
  cacheLife({ stale: 30 });
  cacheTag("portal:services", "portal:contributions");
  const access = await requireServicesPermission("services.view");
  if (!/^[0-9a-f-]{36}$/i.test(serviceId)) notFound();
  const admin = createAdminClient();
  let query = admin.from("services").select("id,name,service_type,service_date,start_time,ended_at,status,church_branch_id,notes,present_count,excused_count,absent_count,branch:church_branches(name)").eq("id", serviceId);
  if (!access.isSystemAdmin) {
    if (!access.branchIds.length) notFound();
    query = query.in("church_branch_id", access.branchIds);
  }
  const { data: service, error } = await query.maybeSingle();
  if (error) throw new Error("Unable to load this service.");
  if (!service) notFound();
  const status = effectiveStoredServiceStatus(service);
  const branch = Array.isArray(service.branch) ? service.branch[0] : service.branch;
  const { data: type } = await admin.from("service_types").select("name").eq("key", service.service_type).maybeSingle();
  const canViewAttendance = hasPermission(access.permissions, "attendance.view");
  const canViewContributions = hasPermission(access.permissions, "contributions.view");
  const tabs = [
    ...(canViewAttendance ? [{ id: "attendance", label: "Attendance" }] : []),
    ...(canViewContributions ? [{ id: "contributions", label: "Contributions" }] : []),
  ];
  const activeTab = tabs.find(tab => tab.id === queryParams?.tab)?.id ?? tabs[0]?.id;
  const detailPath = `/portal/services/${service.id}`;
  const returnTo = portalReturnHref(queryParams?.returnTo, detailPath);
  const search = typeof queryParams?.search === "string" ? queryParams.search.trim().slice(0, 100) : "";
  function tabHref(tab: string, page = 1, search = "") {
    const query = new URLSearchParams({ tab });
    if (returnTo) query.set("returnTo", returnTo);
    if (page > 1) query.set("page", String(page));
    if (search) query.set("search", search);
    return `${detailPath}?${query}`;
  }
  const attendanceCounts = { present: 0, absent: 0, excused: 0 };
  const attendanceCountQueries = [];
  if (activeTab === "attendance" && service.status === "completed" &&
      service.present_count !== null && service.excused_count !== null && service.absent_count !== null) {
    attendanceCounts.present = service.present_count;
    attendanceCounts.excused = service.excused_count;
    attendanceCounts.absent = service.absent_count;
  } else if (activeTab === "attendance") {
    attendanceCountQueries.push(...(["present", "absent", "excused"] as const).map(async attendanceStatus => {
      const { count, error: attendanceError } = await admin.from("attendance_records").select("id", { count: "exact", head: true }).eq("service_id", service.id).eq("attendance_status", attendanceStatus);
      if (attendanceError) throw new Error("Unable to load service attendance.");
      attendanceCounts[attendanceStatus] = count ?? 0;
    }));
  }
  const end = service.ended_at ? new Date(service.ended_at) : null;
  const minutes = serviceDurationMinutes(service.service_date, service.start_time, service.ended_at);
  const duration = minutes === null ? (status === "ongoing" ? "In progress" : "Not recorded") : formatServiceDuration(minutes);
  const canEdit = hasPermission(access.permissions, "services.update");
  const canDelete = status !== "completed" && hasPermission(access.permissions, "services.delete");
  const canChangeStatus = canEdit && (status === "scheduled" || status === "ongoing");
  const [attendees] = await Promise.all([
    activeTab === "attendance" ? loadServiceAttendees(admin, service.id, search, Number(queryParams?.page)) : null,
    ...attendanceCountQueries,
  ]);
  return <PageContainer>
    <PageHeader inTopBar title="Service Details" backHref="/portal/services" backLabel="Back to Services" />
    <BranchCard context={<div className="flex items-start justify-between gap-3">
      <div className="flex min-w-0 items-center gap-3 sm:gap-4">
        <CalendarDays className="size-7 shrink-0 text-[#365FA6] sm:size-8 lg:size-9" aria-hidden="true" />
        <div className="min-w-0">
          <h2 className="break-words font-body text-2xl font-semibold leading-tight tracking-tight text-[#203264] sm:text-3xl lg:text-4xl">{service.name}</h2>
          <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-slate-600">
            <p className="flex min-w-0 items-start gap-1.5 leading-relaxed">
              <MapPin className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
              <span className="min-w-0 break-words">{branch?.name ?? "Unknown branch"}</span>
            </p>
            <p className="min-w-0 break-words">{type?.name ?? formatServiceType(service.service_type)}</p>
          </div>
        </div>
      </div>
      <ServiceStatusIcon status={status} />
    </div>} actionsLabel="Service actions" actions={(canChangeStatus || canDelete) && <>
        {canEdit && status === "scheduled" && <Button size="sm" variant="outline" asChild>
          <Link preserveContext href={`/portal/services/${service.id}/edit`}><Pencil aria-hidden="true" />Edit Service</Link>
        </Button>}
        {canChangeStatus && <ServiceLifecycleActions id={service.id} status={status} toolbar />}
        {canDelete && <DeleteServiceAction serviceId={service.id} name={service.name} onDetailPage />}
    </>}>
      <dl className="grid grid-cols-2 gap-x-4 gap-y-3 sm:grid-cols-4">
        <div><dt className="text-sm text-slate-500">Date</dt><dd>{new Date(`${service.service_date}T00:00:00+08:00`).toLocaleDateString("en-PH", { timeZone: "Asia/Manila", dateStyle: "medium" })}</dd></div>
        <div><dt className="text-sm text-slate-500">Start time (Asia/Manila)</dt><dd>{service.start_time ? new Date(`2000-01-01T${service.start_time}+08:00`).toLocaleTimeString("en-PH", { timeZone: "Asia/Manila", hour: "numeric", minute: "2-digit" }) : "Not set"}</dd></div>
        <div><dt className="text-sm text-slate-500">End time (Asia/Manila)</dt><dd>{end ? end.toLocaleString("en-PH", { timeZone: "Asia/Manila", dateStyle: "medium", timeStyle: "short" }) : status === "ongoing" ? "In progress" : "Not recorded"}</dd></div>
        <div><dt className="text-sm text-slate-500">Duration</dt><dd className="tabular-nums text-[#203264]">{duration}</dd></div>
      </dl>
    </BranchCard>
    {activeTab && <ServiceRecordsTabs tabs={tabs.map(tab => ({ ...tab, href: tabHref(tab.id) }))} activeTab={activeTab}>
      {activeTab === "attendance" && attendees && <div className="space-y-3">
        {status === "cancelled" && Object.values(attendanceCounts).some(count => count > 0) &&
          <p role="status" className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
            This cancelled service has recorded attendance. Its history is preserved and read-only, and does not count toward attendance calculations.
          </p>}
        <ServiceRecordsSummary metrics={[
          { label: status === "completed" ? "Attended (Present)" : "Recorded Present check-ins", value: attendanceCounts.present.toLocaleString("en-PH") },
          { label: "Absent", value: attendanceCounts.absent.toLocaleString("en-PH") },
          { label: "Excused", value: attendanceCounts.excused.toLocaleString("en-PH") },
        ]} />
        {status !== "completed" && <p className="text-sm text-slate-500">These are recorded entries only. Attendance calculations include completed services only.</p>}
        <ServiceAttendees attendees={attendees} search={search} detailPath={detailPath} serviceId={service.id}
          returnTo={returnTo} canRecord={status === "ongoing" && hasPermission(access.permissions, "attendance.record")}
          clearHref={tabHref("attendance")} hrefForPage={page => tabHref("attendance", page, search)} />
      </div>}
      {activeTab === "contributions" && <ServiceContributions admin={admin} serviceId={service.id}
        canRecord={status !== "cancelled" && hasPermission(access.permissions, "contributions.create")}
        branchId={service.church_branch_id} page={Number(queryParams?.page)} search={search}
        detailPath={detailPath} returnTo={returnTo} clearHref={tabHref("contributions")}
        hrefForPage={page => tabHref("contributions", page, search)} />}
    </ServiceRecordsTabs>}
    {service.notes && <Card><CardContent className={standardCardPadding}>
      <p className="whitespace-pre-wrap text-sm text-slate-600">{service.notes}</p>
    </CardContent></Card>}
  </PageContainer>;
}
