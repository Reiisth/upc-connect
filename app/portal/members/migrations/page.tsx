import { Suspense } from "react";
import { redirect } from "next/navigation";

type Search = Record<string, string | string[] | undefined>;

export default function LegacyMigrationRecordsPage({ searchParams }: { searchParams: Promise<Search> }) {
  return <Suspense><RedirectToMigrations searchParams={searchParams} /></Suspense>;
}

async function RedirectToMigrations({ searchParams }: { searchParams: Promise<Search> }) {
  const query = new URLSearchParams();
  for (const [key, value] of Object.entries(await searchParams)) {
    for (const entry of Array.isArray(value) ? value : value === undefined ? [] : [value]) query.append(key, entry);
  }
  return redirect(query.size ? `/portal/migrations?${query}` : "/portal/migrations");
}
