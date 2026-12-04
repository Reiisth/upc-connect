import { cacheLife, cacheTag } from "next/cache";
import { PageSkeleton } from "@/components/ui/page-skeleton";
import { Suspense } from "react";
import Link from "@/components/ui/intent-link";
import { notFound } from "next/navigation";
import { Pencil, ClipboardCheck } from "lucide-react";
import { PageContainer } from "@/components/ui/page-container";
import { PageHeader } from "@/components/ui/page-header";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { createAdminClient } from "@/lib/supabase/admin";
import { hasPermission } from "@/lib/permissions";
import { formatServiceDuration, serviceDurationMinutes } from "@/lib/service-formatting";
import { requireServicesPermission } from "../access";
import { effectiveStoredServiceStatus } from "../lifecycle";
import ServiceLifecycleActions from "../ServiceLifecycleActions";
import { DeleteServiceAction } from "../DeleteServiceAction";
import ServiceStatusIcon from "../ServiceStatusIcon";

type Props = { params: Promise<{ serviceId: string }> };
export default function ServicePage(props: Props) {
  return <Suspense fallback={<PageSkeleton kind="detail" fields={4} metrics={0} columns={5} label="services" />}><Content {...props} /></Suspense>;
}

async function Content({ params }: Props) {
  "use cache: private";
  cacheLife({ stale: 30 });
  cacheTag("portal:services");
  const access = await requireServicesPermission("services.view");
  const { serviceId } = await params;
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
  const attendanceCounts = { present: 0, absent: 0, excused: 0 };
  if (canViewAttendance && service.status === "completed" &&
      service.present_count !== null && service.excused_count !== null && service.absent_count !== null) {
    attendanceCounts.present = service.present_count;
    attendanceCounts.excused = service.excused_count;
    attendanceCounts.absent = service.absent_count;
  } else if (canViewAttendance) {
    await Promise.all((["present", "absent", "excused"] as const).map(async attendanceStatus => {
      const { count, error: attendanceError } = await admin.from("attendance_records").select("id", { count: "exact", head: true }).eq("service_id", service.id).eq("attendance_status", attendanceStatus);
      if (attendanceError) throw new Error("Unable to load service attendance.");
      attendanceCounts[attendanceStatus] = count ?? 0;
    }));
  }
  const end = service.ended_at ? new Date(service.ended_at) : null;
  const minutes = serviceDurationMinutes(service.service_date, service.start_time, service.ended_at);
  const duration = minutes === null ? (status === "ongoing" ? "In progress" : "Not recorded") : formatServiceDuration(minutes);
  const canEdit = hasPermission(access.permissions, "services.update");
  return <PageContainer>
    <PageHeader inTopBar title={service.name} description={type?.name ?? service.service_type} backHref="/portal/services" backLabel="Back to Services" />
    <Card><CardContent className="space-y-4 p-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <ServiceStatusIcon status={status} />
        <div className="ml-auto flex flex-wrap items-center justify-end gap-1">
      {canEdit && status === "scheduled" && <Button size="sm" variant="outline" asChild><Link preserveContext href={`/portal/services/${service.id}/edit`}><Pencil aria-hidden="true" />Edit Service</Link></Button>}
      {canEdit && <ServiceLifecycleActions id={service.id} status={status} toolbar />}
      {hasPermission(access.permissions, "services.delete") && <DeleteServiceAction serviceId={service.id} name={service.name} onDetailPage />}
      {hasPermission(access.permissions, "attendance.view") && <Button size="sm" variant="outline" asChild><Link preserveContext href={`/portal/attendance/${service.id}`}><ClipboardCheck aria-hidden="true" />{status === "ongoing" ? "Manage Attendance" : "View Attendance History"}</Link></Button>}
    </div>
      </div>
      <dl className="grid gap-4 sm:grid-cols-2">
        <div><dt className="text-sm text-slate-500">Branch</dt><dd>{branch?.name ?? "Unknown branch"}</dd></div>
        <div><dt className="text-sm text-slate-500">Date</dt><dd>{new Date(`${service.service_date}T00:00:00+08:00`).toLocaleDateString("en-PH", { timeZone: "Asia/Manila", dateStyle: "medium" })}</dd></div>
        <div><dt className="text-sm text-slate-500">Start time (Asia/Manila)</dt><dd>{service.start_time ? new Date(`2000-01-01T${service.start_time}+08:00`).toLocaleTimeString("en-PH", { timeZone: "Asia/Manila", hour: "numeric", minute: "2-digit" }) : "Not set"}</dd></div>
        <div><dt className="text-sm text-slate-500">End time (Asia/Manila)</dt><dd>{end ? end.toLocaleString("en-PH", { timeZone: "Asia/Manila", dateStyle: "medium", timeStyle: "short" }) : status === "ongoing" ? "In progress" : "Not recorded"}</dd></div>
        <div><dt className="text-sm text-slate-500">Duration</dt><dd className="text-xl font-semibold text-[#203264]">{duration}</dd><p className="text-xs text-slate-500">From scheduled start to recorded completion.</p></div>
        {canViewAttendance && <div><dt className="text-sm text-slate-500">Attended (Present)</dt><dd className="text-3xl font-semibold text-green-700">{attendanceCounts.present.toLocaleString("en-PH")}</dd></div>}
        {canViewAttendance && <div><dt className="text-sm text-slate-500">Absent</dt><dd className="text-3xl font-semibold text-red-700">{attendanceCounts.absent.toLocaleString("en-PH")}</dd></div>}
        {canViewAttendance && <div><dt className="text-sm text-slate-500">Excused</dt><dd className="text-3xl font-semibold text-amber-700">{attendanceCounts.excused.toLocaleString("en-PH")}</dd></div>}
      </dl>
      {service.notes && <p className="whitespace-pre-wrap text-sm text-slate-600">{service.notes}</p>}
    </CardContent></Card>
  </PageContainer>;
}
