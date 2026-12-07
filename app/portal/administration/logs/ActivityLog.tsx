"use client";

import { useState, useTransition, type ReactNode } from "react";
import { ChevronDown } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { FeedbackMessage } from "@/components/ui/feedback-message";
import { StatusBadge } from "@/components/ui/status-badge";
import { activityLabel } from "@/lib/activity/filters";
import { formatManilaTimestamp, toManilaDateTimeValue } from "@/lib/manila-time";
import type { ActivityRecord, loadSystemActivity } from "@/lib/activity/read";

type ActivityPage = Awaited<ReturnType<typeof loadSystemActivity>>;

export function ActivityLog({ initial, loadMore, showBranch, grid, header }: {
  initial: ActivityPage;
  loadMore: (page: number) => Promise<ActivityPage>;
  showBranch: boolean;
  grid: string;
  header: ReactNode;
}) {
  const [rows, setRows] = useState(initial.rows);
  const [page, setPage] = useState(initial.page);
  const [total, setTotal] = useState(initial.total);
  const [error, setError] = useState("");
  const [pending, startTransition] = useTransition();
  const hasMore = page * initial.pageSize < total;

  function append() {
    if (pending || !hasMore) return;
    setError("");
    startTransition(async () => {
      try {
        const next = await loadMore(page + 1);
        setRows(previous => {
          const seen = new Set(previous.map(row => row.id));
          return [...previous, ...next.rows.filter(row => !seen.has(row.id))];
        });
        setPage(next.page);
        setTotal(next.total);
      } catch {
        setError("More activity could not be loaded. Try again.");
      }
    });
  }

  return (
    <Card className="flex min-h-0 flex-col overflow-hidden rounded-2xl">
      {header}
      <div role="region" aria-label="System log entries" tabIndex={0}
        className="min-h-0 flex-1 overflow-y-auto overscroll-contain focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-primary">
        <ul className="divide-y divide-slate-100">
          {rows.map(row => <li key={row.id}><LogEntry row={row} showBranch={showBranch} grid={grid} /></li>)}
        </ul>
        <span role="status" className="sr-only">{rows.length} events loaded</span>
        {hasMore && <div className="flex flex-col items-center gap-2 border-t border-slate-100 p-3">
          {error && <FeedbackMessage>{error}</FeedbackMessage>}
          <Button variant="outline" size="sm" loading={pending} disabled={pending} onClick={append}>
            {pending ? "Loading..." : "Load more"}
          </Button>
        </div>}
      </div>
    </Card>
  );
}

function LogEntry({ row, showBranch, grid }: { row: ActivityRecord; showBranch: boolean; grid: string }) {
  const changedFields = Array.isArray(row.details.changedFields) ? row.details.changedFields.map(String) : [];

  return (
    <details className="group">
      <summary className={`grid cursor-pointer list-none grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-1 px-4 py-2.5 hover:bg-slate-50 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-primary [&::-webkit-details-marker]:hidden ${grid}`}>
        <time dateTime={row.occurred_at} title={formatManilaTimestamp(row.occurred_at)} className="font-mono text-xs tabular-nums text-slate-600">
          {toManilaDateTimeValue(row.occurred_at).replace("T", " ") || formatManilaTimestamp(row.occurred_at)}
        </time>
        <span className="col-start-1 flex min-w-0 flex-wrap items-center gap-2 sm:col-start-auto">
          <span className="min-w-0 break-words text-sm font-medium text-[#203264]">{activityLabel(row.action, row.resource).trim()}</span>
          {row.source === "sample" && <StatusBadge variant="warning">Sample</StatusBadge>}
        </span>
        <span className="col-start-1 min-w-0 text-xs text-slate-600 sm:col-start-auto sm:truncate" title={row.actor_name}>{row.actor_name}</span>
        {showBranch && <span className="col-start-1 min-w-0 text-xs text-slate-600 sm:col-start-auto sm:truncate" title={row.branch_name ?? "System-wide"}>{row.branch_name ?? "System-wide"}</span>}
        <ChevronDown className="col-start-2 row-start-1 size-4 text-slate-500 transition-transform group-open:rotate-180 motion-reduce:transition-none sm:col-start-auto sm:row-start-auto" aria-hidden="true" />
      </summary>
      <dl className="grid gap-3 border-t border-slate-100 bg-[#F8FAFD] px-4 py-3 text-xs sm:grid-cols-2">
        <LogDetail label="Event key"><code className="break-all">{row.action}</code></LogDetail>
        <LogDetail label="Recorded at"><time dateTime={row.recorded_at}>{formatManilaTimestamp(row.recorded_at)}</time></LogDetail>
        {row.entity_id && <LogDetail label="Record ID"><code className="break-all">{row.entity_id}</code></LogDetail>}
        {changedFields.length > 0 && <LogDetail label="Changed fields">{changedFields.join(", ")}</LogDetail>}
        {row.action === "data.exported" && <LogDetail label="Export">
          {String(row.details.kind ?? "records").replaceAll("_", " ")} ? {String(row.details.format ?? "").toUpperCase()} ? {Number(row.details.rows ?? 0).toLocaleString("en-PH")} records
        </LogDetail>}
        {row.source === "sample" && <LogDetail label="Provenance">Generated sample activity.</LogDetail>}
      </dl>
    </details>
  );
}

function LogDetail({ label, children }: { label: string; children: React.ReactNode }) {
  return <div className="min-w-0">
    <dt className="font-medium text-slate-500">{label}</dt>
    <dd className="mt-0.5 break-words text-slate-800">{children}</dd>
  </div>;
}
