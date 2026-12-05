import { Suspense } from "react";
import { redirect } from "next/navigation";
import { portalReturnHref } from "@/lib/list-context-navigation";
import Loading from "./loading";

type Props = { params: Promise<{ serviceId: string }>; searchParams?: Promise<{ returnTo?: string }> };

export default function LegacyAttendancePage(props: Props) {
  return <Suspense fallback={<Loading />}><Forward {...props} /></Suspense>;
}

async function Forward({ params, searchParams }: Props) {
  const [{ serviceId }, query] = await Promise.all([params, searchParams]);
  const path = `/portal/services/${encodeURIComponent(serviceId)}/attendance`;
  const returnTo = portalReturnHref(query?.returnTo, path);
  return redirect(returnTo ? `${path}?returnTo=${encodeURIComponent(returnTo)}` : path);
}
