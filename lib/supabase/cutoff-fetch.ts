import { cutoffExclusiveInstant, recordsCutoff } from "@/lib/records-cutoff";

const dateColumns: Record<string, string> = {
  services: "service_date", baptism_records: "baptism_date",
  financial_contributions: "contribution_date", member_follow_ups: "follow_up_date",
};
const instantColumns: Record<string, string> = {
  members: "created_at", member_migrations: "recorded_at", member_status_counts: "recorded_at",
  member_follow_up_cases: "opened_at",
};

/** Filter at PostgREST, BEFORE its counts, limits and pagination. Never rewrites mutations or auth. */
export function cutoffReadUrl(input: string, method = "GET"): string {
  const cutoff = recordsCutoff();
  if (!cutoff || !["GET", "HEAD"].includes(method.toUpperCase())) return input;
  const url = new URL(input);
  const match = /\/rest\/v1\/([^/]+)$/.exec(url.pathname);
  if (!match) return input;
  const table = match[1];
  if (table === "baptism_records") url.searchParams.append("and", `(or(baptism_date.is.null,baptism_date.lte.${cutoff}))`);
  else if (dateColumns[table]) url.searchParams.append(dateColumns[table], `lte.${cutoff}`);
  if (instantColumns[table]) url.searchParams.append(instantColumns[table], `lt.${cutoffExclusiveInstant()}`);
  if (table === "attendance_records") {
    // Records can be entered later than the service. Filter their event date,
    // using a separate inner relation so even HEAD/count-only reads are scoped.
    const select = url.searchParams.get("select") || "*";
    url.searchParams.set("select", `${select},cutoff_service:services!inner(service_date)`);
    url.searchParams.append("cutoff_service.service_date", `lte.${cutoff}`);
  }
  if (table === "ai_report_documents") {
    url.searchParams.append("result->reportingContext->dateRange->>to", `lte.${cutoff}`);
    url.searchParams.append("result->reportingContext->>asOfDate", `lte.${cutoff}`);
  }
  return url.toString();
}

export function withRecordsCutoff(next: typeof fetch): typeof fetch {
  return async (input, init) => {
    const method = init?.method ?? (input instanceof Request ? input.method : "GET");
    const original = input instanceof Request ? input.url : input.toString();
    const filtered = cutoffReadUrl(original, method);
    return next(filtered === original ? input : input instanceof Request ? new Request(filtered, input) : filtered, init);
  };
}
