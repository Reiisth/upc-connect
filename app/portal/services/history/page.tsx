import { Suspense } from "react";
import { redirect } from "next/navigation";
import { hasPermission } from "@/lib/permissions";
import { requireAttendancePermission } from "../../attendance/access";
import Loading from "./loading";

export default function LegacyAttendanceHistoryPage() {
  return <Suspense fallback={<Loading />}>
    <RedirectToServices />
  </Suspense>;
}

async function RedirectToServices() {
  const { permissions } = await requireAttendancePermission("attendance.view");
  return redirect(hasPermission(permissions, "services.view") ? "/portal/services" : "/portal/attendance");
}
