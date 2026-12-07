"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Check, ChevronDown, ClipboardCheck, Download, FileUp, History as HistoryIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardTitle, standardCardPadding } from "@/components/ui/card";
import { FormActions } from "@/components/ui/form-actions";
import { compactFormActions, compactFormGrid, compactFormSection } from "@/components/ui/compact-form-styles";
import { FeedbackMessage } from "@/components/ui/feedback-message";
import { FormField } from "@/components/ui/form-field";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { Pagination } from "@/components/ui/pagination";
import { StatusBadge } from "@/components/ui/status-badge";
import { Table, TableHeader, TableHead, TableRow, TableBody, TableCell } from "@/components/ui/table";
import { formatManilaTimestamp } from "@/lib/manila-time";
import { IMPORT_CATALOG, MAX_IMPORT_BYTES, type ImportKind, type ImportPreview } from "@/lib/historical-imports/catalog";
import { previewHistoricalImport, commitHistoricalImport } from "./actions";

type History = { id: string; kind: ImportKind; source: string; file_name: string; status: string; row_count: number; imported_count: number; skipped_count: number; created_at: string; imported_at: string | null };

export default function HistoricalImports({ kinds, branchSelected, storageReady, history }: { kinds: ImportKind[]; branchSelected: boolean; storageReady: boolean; history: History[] }) {
  const [kind, setKind] = useState<ImportKind>(kinds[0] ?? "members");
  const [source, setSource] = useState("legacy-register");
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<ImportPreview | null>(null);
  const [page, setPage] = useState(1);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [pending, startTransition] = useTransition();
  const router = useRouter();
  const allowed = branchSelected && storageReady && kinds.length > 0;
  function reset() { setPreview(null); setError(""); setSuccess(""); setPage(1); }
  function downloadIssues() {
    if (!preview) return;
    const cell = (value: string) => `"${(/^[=+\-@\t\r]/.test(value) ? "'" + value : value).replaceAll('"', '""')}"`;
    const text = "\uFEFFRow,External ID,Status,Message\r\n" + preview.rows.map(row => [String(row.row), row.externalId, row.status, row.message].map(cell).join(",")).join("\r\n");
    const url = URL.createObjectURL(new Blob([text], { type: "text/csv;charset=utf-8" }));
    const link = document.createElement("a"); link.href = url; link.download = `${kind}-import-validation.csv`; link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
  return <div className="space-y-4">
    {!branchSelected && <FeedbackMessage variant="info">Choose one branch in the top bar to import its historical records.</FeedbackMessage>}
    {!storageReady && <FeedbackMessage>Historical imports are temporarily unavailable.</FeedbackMessage>}
    {!kinds.length && <FeedbackMessage variant="info">Your account cannot import any of the available record types.</FeedbackMessage>}
    <Card className={`space-y-4 ${compactFormSection}`}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="flex items-center gap-2 font-radio-canada font-semibold text-[#203264]">
          <FileUp className="size-4 text-[#365FA6]" aria-hidden="true" />Upload Records
        </h2>
        {allowed && <Button asChild variant="outline" size="sm"><a href="/api/administration/imports/template?kind=references"><Download />Reference IDs</a></Button>}
      </div>
      <form className="space-y-4" aria-label="Historical import upload" onSubmit={event => {
        event.preventDefault(); if (!allowed || pending || !file) return;
        const form = new FormData(); form.set("kind", kind); form.set("source", source); form.set("file", file);
        reset(); startTransition(async () => {
          try { const result = await previewHistoricalImport(form); setError(result.error ?? ""); setPreview(result.preview ?? null); }
          catch { setError("The preview could not be loaded. Try again."); }
        });
      }}>
        <fieldset disabled={!allowed || pending} className="space-y-4">
          <div className={compactFormGrid}>
            <FormField label="Record Type" htmlFor="import-kind"><Select id="import-kind" value={kind} onChange={event => { setKind(event.target.value as ImportKind); setFile(null); reset(); }}>
              {kinds.map(value => <option key={value} value={value}>{IMPORT_CATALOG[value].label}</option>)}
            </Select></FormField>
            <FormField label="Source" htmlFor="import-source"><Input id="import-source" required maxLength={80} value={source} onChange={event => { setSource(event.target.value); reset(); }} aria-describedby="import-source-help" /></FormField>
          </div>
          <p id="import-source-help" className="text-xs text-slate-500">Use the same source and external IDs for related files and retries, for example “legacy-register”.</p>
          {allowed && <div className="flex flex-wrap gap-2">
            <Button asChild variant="outline" size="sm"><a href={`/api/administration/imports/template?kind=${kind}&format=xlsx`}><Download />Excel template</a></Button>
            <Button asChild variant="outline" size="sm"><a href={`/api/administration/imports/template?kind=${kind}&format=csv`}><Download />CSV template</a></Button>
          </div>}
          <FormField label="Excel or CSV File" htmlFor="import-file" required description="Up to 500 records and 2 MB per file."><Input key={kind} id="import-file" required type="file" accept=".xlsx,.csv" className="h-auto min-h-9 py-1.5 text-sm file:mr-3 file:rounded-xl file:border-0 file:bg-[#EEF3FB] file:px-3 file:py-1 file:text-sm file:font-medium file:text-[#203264]" onChange={event => {
            const selected = event.target.files?.[0] ?? null; reset();
            if (selected && selected.size > MAX_IMPORT_BYTES) { setFile(null); setError("Choose a file no larger than 2 MB."); }
            else setFile(selected);
          }} /></FormField>
          <FormActions className={compactFormActions}>
            <Button type="submit" loading={pending} disabled={!file || pending}><FileUp />{pending ? "Processing..." : "Preview import"}</Button>
          </FormActions>
        </fieldset>
      </form>
      <details className="group rounded-2xl border border-slate-200 p-3">
        <summary className="flex cursor-pointer list-none items-center justify-between gap-2 text-sm font-medium text-[#203264] [&::-webkit-details-marker]:hidden">
          Columns and Import Order <ChevronDown className="size-4 transition-transform group-open:rotate-180 motion-reduce:transition-none" aria-hidden="true" />
        </summary>
        <div className="mt-3 space-y-3 text-sm text-slate-600"><p>Use the template headers and one data sheet. Enter dates as YYYY-MM-DD and times in Asia/Manila. Paste values in place of formulas.</p><p>Import Members and Services first, then Attendance, Baptisms, and Contributions. For links, use a system UUID from Reference IDs or an external_id from an earlier import with the same source.</p>
          <p>Imports add records only. Existing records and profiles are never overwritten. Completed services keep only the attendance supplied in your file; missing attendees are not added.</p>
          {kind === "members" && <p>Registration dates drive historical membership totals. Leave registered_on blank or omit its column to use today in Asia/Manila. Member status is the current status; historical status changes are not inferred. Accounts are connected separately.</p>}
          <dl className="space-y-2">{IMPORT_CATALOG[kind].columns.map(column => <div key={column.key}><dt className="font-medium text-[#203264]">{column.key}{column.required ? " *" : ""}</dt><dd>{column.help}{column.options ? ` Options: ${column.options.join(", ")}.` : ""}</dd></div>)}</dl>
        </div>
      </details>
    </Card>
    {error && <FeedbackMessage>{error}</FeedbackMessage>}
    {success && <FeedbackMessage variant="success">{success}</FeedbackMessage>}
    {preview && <Card className={`space-y-4 ${standardCardPadding}`} aria-label="Import preview">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-2"><div><CardTitle className="flex items-center gap-2"><ClipboardCheck className="size-4 text-[#365FA6]" aria-hidden="true" /><h2>Import Preview</h2></CardTitle><p role="status" className="mt-1 text-sm tabular-nums text-slate-600">{preview.ready} ready · {preview.skipped} already imported · {preview.errors} errors</p></div><Button variant="outline" size="sm" onClick={downloadIssues}><Download />Validation report</Button></div>
      {preview.errors > 0 && <FeedbackMessage variant="warning">Fix the errors in your file and preview it again. Nothing has been imported.</FeedbackMessage>}
      <Table mobileCards mobileLabels={["External ID", "File Row", "Record", "Status", "Validation"]} pagination={{ page, pageSize: 10 }} onSortChange={() => setPage(1)}>
        <TableHeader><TableRow><TableHead>External ID</TableHead><TableHead>File Row</TableHead><TableHead>Record</TableHead><TableHead>Status</TableHead><TableHead>Validation</TableHead></TableRow></TableHeader>
        <TableBody>{preview.rows.map(row => <TableRow key={row.row} mobile={{ title: row.externalId || `Row ${row.row}`, subtitle: <><p>File row {row.row}</p><p>{row.summary}</p></>, meta: <StatusBadge variant={row.status === "error" ? "danger" : row.status === "skip" ? "muted" : "success"}>{row.status}</StatusBadge> }}>
          <TableCell>{row.externalId || "—"}</TableCell><TableCell>{row.row}</TableCell><TableCell>{row.summary ?? "—"}</TableCell><TableCell><StatusBadge variant={row.status === "error" ? "danger" : row.status === "skip" ? "muted" : "success"}>{row.status}</StatusBadge></TableCell><TableCell>{row.message}</TableCell>
        </TableRow>)}</TableBody>
      </Table>
      <Pagination label="Import preview pagination" page={page} pageSize={10} total={preview.rows.length} noun="file rows" onPageChange={setPage} />
      <FormActions className={compactFormActions}><p className="mr-auto text-xs text-slate-500">Preview expires after one hour. The whole batch saves together.</p><Button disabled={pending || !preview.batchId || preview.errors > 0 || preview.ready === 0} loading={pending} onClick={() => {
        if (!preview.batchId || pending) return;
        setError(""); startTransition(async () => {
          try {
            const result = await commitHistoricalImport(preview.batchId!);
            if (result.error) { setError(result.error); return; }
            setSuccess(`Imported ${result.imported} records. Skipped ${result.skipped} previously imported records.`); setPreview(null); router.refresh();
          } catch { setError("The result could not be confirmed. Preview the same file again before retrying; existing external IDs prevent duplicate imports."); }
        });
      }}><Check />Import {preview.ready} records</Button></FormActions>
    </Card>}
    {history.length > 0 && <Card className={`space-y-3 ${standardCardPadding}`}><CardTitle className="flex items-center gap-2 border-b border-slate-200 pb-2"><HistoryIcon className="size-4 text-[#365FA6]" aria-hidden="true" /><h2>Recent Imports</h2></CardTitle>
      <Table mobileCards mobileLabels={["File", "Type", "Source", "Status", "Imported", "Skipped", "Created"]}>
        <TableHeader><TableRow>{["File", "Type", "Source", "Status", "Imported", "Skipped", "Created"].map(label => <TableHead key={label}>{label}</TableHead>)}</TableRow></TableHeader>
        <TableBody>{history.map(batch => <TableRow key={batch.id} mobile={{ title: batch.file_name, subtitle: IMPORT_CATALOG[batch.kind]?.label ?? batch.kind, meta: batch.status }}><TableCell>{batch.file_name}</TableCell><TableCell>{IMPORT_CATALOG[batch.kind]?.label ?? batch.kind}</TableCell><TableCell>{batch.source}</TableCell><TableCell>{batch.status}</TableCell><TableCell>{batch.imported_count}</TableCell><TableCell>{batch.skipped_count}</TableCell><TableCell>{formatManilaTimestamp(batch.created_at)}</TableCell></TableRow>)}</TableBody>
      </Table>
    </Card>}
  </div>;
}
