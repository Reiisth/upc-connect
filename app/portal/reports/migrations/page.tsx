import { Suspense } from "react";
import { redirect } from "next/navigation";
import type { ReportSearchParams } from "../filters";

type Props = { searchParams: Promise<ReportSearchParams> };

export default function MigrationReportsPage(props: Props) {
  return <Suspense><RedirectToDashboard {...props} /></Suspense>;
}

async function RedirectToDashboard({ searchParams }: Props) {
  const filters = await searchParams;
  const query = new URLSearchParams({ tab: "migrations" });
  for (const key of ["branch", "range", "from", "to", "grouping"]) {
    const value = filters[key];
    if (typeof value === "string" && value) query.set(key, value);
  }
  return redirect("/portal/reports?" + query);
}
