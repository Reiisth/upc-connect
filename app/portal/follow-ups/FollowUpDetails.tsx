import { ClipboardPen, X } from "lucide-react";
import { useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { StatusBadge } from "@/components/ui/status-badge";
import { formatAttendanceDate } from "@/lib/inactivity/presentation";
import { FollowUpOutcomeBadge } from "./FollowUpOutcomeBadge";
import { getDueStatus, METHOD_LABELS, type FollowUpListRow } from "./types";
import { reopenFollowUpCase } from "./actions";

export function FollowUpDueBadge({ status }: { status: ReturnType<typeof getDueStatus> }) {
  if (status !== "today" && status !== "overdue") return null;
  return <StatusBadge variant={status === "overdue" ? "danger" : "warning"}>
    {status === "overdue" ? "Overdue" : "Due Today"}
  </StatusBadge>;
}

export function FollowUpDetails({ record, today, onClose, canReopen = false }: {
  record: FollowUpListRow; today: string; onClose: () => void; canReopen?: boolean;
}) {
  const [error, setError] = useState("");
  const [pending, startTransition] = useTransition();
  const followUpCase = record.followUpCase;
  const fields = [
    ["Branch", record.branchName],
    ["Follow-up date", formatAttendanceDate(record.followUpDate)],
    ["Method", METHOD_LABELS[record.method]],
    ["Followed up by", record.performerName || "Not specified"],
    ["Outcome", <FollowUpOutcomeBadge outcome={record.outcome} />],
    ["Next follow-up", formatAttendanceDate(record.attempts?.[0]?.nextFollowUpDate ?? record.nextFollowUpDate)],
  ] as const;
  return <Dialog open onClose={onClose} labelledBy="follow-up-details-title" className="max-w-lg">
    <div className="flex items-start justify-between gap-3">
      <div className="min-w-0">
        <h2 id="follow-up-details-title" className="flex items-center gap-2 font-radio-canada text-lg font-semibold text-[#203264]"><ClipboardPen aria-hidden="true" className="size-5 shrink-0 text-[#365FA6]" />Follow-up details</h2>
        <p className="mt-1 break-words text-sm font-medium text-slate-600">{record.memberName}</p>
      </div>
      <Button type="button" variant="ghost" size="icon" data-dialog-initial-focus aria-label="Close follow-up details" onClick={onClose} className="!size-8 shrink-0 rounded-full"><X aria-hidden="true" /></Button>
    </div>
    {followUpCase ? <div className="mt-4 space-y-4 border-t border-slate-200 pt-4">
      <dl className="grid grid-cols-2 gap-3 text-sm">
        <div><dt className="text-xs text-slate-500">Branch</dt><dd>{record.branchName}</dd></div>
        <div><dt className="text-xs text-slate-500">Opened</dt><dd>{formatAttendanceDate(followUpCase.openedDate)}</dd></div>
        <div><dt className="text-xs text-slate-500">Status</dt><dd>{followUpCase.closeReason === "branch_changed" ? "Closed after branch change" : followUpCase.closeReason === "member_archived" ? "Closed after member archive" : followUpCase.closedAt ? "Resolved" : "Active"}</dd></div>
        <div><dt className="text-xs text-slate-500">Next follow-up</dt><dd>{followUpCase.closedAt ? "—" : followUpCase.nextDueDate ? formatAttendanceDate(followUpCase.nextDueDate) : record.awaitingFirstContact ? "Needs first contact" : "Needs contact"} <FollowUpDueBadge status={getDueStatus(followUpCase.nextDueDate, today)} /></dd></div>
      </dl>
      <h3 className="font-semibold text-[#203264]">Contact history</h3>
      {record.attempts?.length ? <ol className="space-y-2">{record.attempts.map(attempt => <li key={attempt.id} className="space-y-1 rounded-xl border border-slate-200 p-3 text-sm">
        <div className="flex flex-wrap items-center justify-between gap-2"><p className="font-medium">{formatAttendanceDate(attempt.followUpDate)} · {METHOD_LABELS[attempt.method]}</p><FollowUpOutcomeBadge outcome={attempt.outcome} /></div>
        <p className="text-slate-600">{attempt.performerName || "Performer unspecified"}</p>
        {attempt.nextFollowUpDate && <p className="text-xs text-slate-600">Next contact planned for {formatAttendanceDate(attempt.nextFollowUpDate)}</p>}
        {attempt.notes && <p className="whitespace-pre-wrap break-words">{attempt.notes}</p>}
      </li>)}</ol> : <p className="text-sm text-slate-500">No contact recorded yet.</p>}
      {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
      {canReopen && record.branchIsActive && followUpCase.closeReason === "resolved" && <Button type="button" loading={pending} variant="outline" onClick={() => {
        setError("");
        startTransition(async () => {
          try {
            const result = await reopenFollowUpCase(followUpCase.id);
            if (result.error) setError(result.error);
            else onClose();
          } catch { setError("Unable to reopen this case. Try again."); }
        });
      }}>Reopen case</Button>}
    </div> : <dl className="mt-4 grid grid-cols-2 gap-4 border-t border-slate-200 pt-4">
      {fields.map(([label, value]) => <div key={label} className="min-w-0">
        <dt className="text-xs font-medium text-slate-500">{label}</dt><dd className="mt-1 break-words text-sm text-[#203264]">{value}</dd>
      </div>)}
      <div className="col-span-full border-t border-slate-200 pt-3">
        <dt className="text-xs font-medium text-slate-500">Notes</dt><dd className="mt-1 whitespace-pre-wrap break-words text-sm text-[#203264]">{record.notes || "No notes"}</dd>
      </div>
    </dl>}
  </Dialog>;
}
