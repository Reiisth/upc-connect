import { Suspense } from "react";
import { cacheLife, cacheTag } from "next/cache";
import { notFound, redirect } from "next/navigation";
import { PageContainer } from "@/components/ui/page-container";
import { PageHeader } from "@/components/ui/page-header";
import { portalReturnHref } from "@/lib/list-context-navigation";
import { hasPermission } from "@/lib/permissions";
import { readAllPages } from "@/lib/supabase/read-all-pages";
import { createAdminClient } from "@/lib/supabase/admin";
import { serviceStartInstant } from "@/lib/manila-time";
import { formatServiceDate } from "@/lib/service-formatting";
import { formatServiceType } from "../../types";
import AttendanceView from "../../../attendance/AttendanceView";
import { requireAttendancePermission } from "../../../attendance/access";
import { loadAccessibleService, loadAttendanceRows } from "../../../attendance/data";
import { getPresentMembers } from "../../../attendance/types";
import QrAttendanceScanner from "../../../attendance/[serviceId]/scan/QrAttendanceScanner";
import { canCorrectServiceAttendance, canRecordServiceAttendance } from "../../lifecycle";
import Loading from "./loading";

type Props = {
  params: Promise<{ serviceId: string }>;
  searchParams?: Promise<{ returnTo?: string }>;
};

export default function AttendanceRecordingPage(props: Props) {
  return <Suspense fallback={<Loading />}><Content {...props} /></Suspense>;
}

async function Content({ params, searchParams }: Props) {
  const [{ serviceId }, query] = await Promise.all([params, searchParams]);
  return RecordingContent(serviceId, query?.returnTo);
}

async function RecordingContent(serviceId: string, requestedReturn: string | undefined) {
  "use cache: private";
  cacheLife({ stale: 30 });
  cacheTag("portal:attendance");
  const access = await requireAttendancePermission("attendance.view");
  const admin = createAdminClient();
  const service = await loadAccessibleService(access, admin, serviceId);
  if (!service) notFound();

  const canViewService = hasPermission(access.permissions, "services.view");
  const detailPath = `/portal/services/${service.id}?tab=attendance`;
  const returnTo = portalReturnHref(requestedReturn, `/portal/services/${service.id}/attendance`);
  const terminal = service.status === "completed" || service.status === "cancelled";
  if (terminal && canViewService) {
    return redirect(returnTo && !returnTo.startsWith(`/portal/services/${service.id}?`)
      ? `${detailPath}&returnTo=${encodeURIComponent(returnTo)}` : detailPath);
  }

  const canRecord = canRecordServiceAttendance(service.status) && hasPermission(access.permissions, "attendance.record");
  const canCorrect = canCorrectServiceAttendance(service.status) && hasPermission(access.permissions, "attendance.correct");
  const [loadedRows, visiting, serviceType, guests] = await Promise.all([
    service.status === "scheduled" ? [] : loadAttendanceRows(admin, service),
    canRecord ? admin.from("church_branches").select("id,name").order("name") : { data: [], error: null },
    canRecord ? admin.from("service_types").select("name").eq("key", service.serviceType).maybeSingle() : null,
    canRecord ? readAllPages((from, to) => admin.from("visitor_attendance").select("id,visitor_name,check_in_time")
      .eq("service_id", service.id).order("check_in_time", { ascending: false }).order("id").range(from, to)) : [],
  ]);
  if (visiting.error) throw new Error("Unable to load visiting member branches.");
  const rows = terminal ? loadedRows.filter(row => row.attendance !== null) : loadedRows;
  const present = [...getPresentMembers(rows, service.churchBranchId), ...guests.map(guest => ({
    recordId: guest.id, memberName: guest.visitor_name, method: "manual", checkInTime: guest.check_in_time,
    visitingMember: false, homeBranchName: "", visitor: true,
  }))].sort((a, b) => (Date.parse(b.checkInTime ?? "") || 0) - (Date.parse(a.checkInTime ?? "") || 0));

  return <PageContainer>
    <PageHeader inTopBar title={canRecord || canCorrect ? "Record Attendance" : "Service Attendance"}
      backHref={canViewService ? detailPath : "/portal/attendance"}
      backLabel={canViewService ? "Back to Service Details" : "Back to Attendance"} />
    {!canRecord && <h2 className="text-lg font-semibold text-[#203264]">{service.name}</h2>}
    {service.status === "cancelled" && rows.length > 0 && <p role="status" className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
      This cancelled service has recorded attendance. Its history is preserved and read-only.
    </p>}
    {service.status === "scheduled" ? <p role="status" className="rounded-xl border border-slate-200 bg-white p-4 text-sm text-slate-600">
      Attendance opens at the scheduled start time.
    </p> : canRecord ? <QrAttendanceScanner key={service.id} serviceId={service.id} initialPresent={present}
      serviceName={service.name} serviceType={serviceType?.data?.name ?? formatServiceType(service.serviceType)}
      branchName={service.branch?.name ?? "Unknown branch"}
      weekday={new Intl.DateTimeFormat("en-PH", { weekday: "long", timeZone: "Asia/Manila" })
        .format(new Date(serviceStartInstant(service.serviceDate, service.startTime)))}
      serviceDate={formatServiceDate(service.serviceDate)} startsAt={serviceStartInstant(service.serviceDate, service.startTime)}
      manualEntry={<AttendanceView serviceId={service.id} serviceBranchId={service.churchBranchId}
        visitingBranches={visiting.data ?? []} rows={rows} canRecord canCorrect={canCorrect} manualOnly />} />
      : <AttendanceView serviceId={service.id} serviceBranchId={service.churchBranchId}
      visitingBranches={visiting.data ?? []} rows={rows} canRecord={canRecord} canCorrect={canCorrect} />}
  </PageContainer>;
}
