"use client";
import { ListLoadingBoundary } from "@/components/ui/list-loading-boundary";
import { TableSortMenu } from "@/components/ui/table-sort-menu";
import type { TableSort } from "@/lib/table-values";
import { Pagination } from "@/components/ui/pagination";


import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { Skeleton } from "@/components/ui/skeleton";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import type { ReportDocumentRow } from "@/lib/ai/report-documents";
import { getSavedReportDocuments } from "./actions";

export default function SavedReportDocuments({ refreshKey }: { refreshKey: string }) {
  const [selection, setSelection] = useState({ key: refreshKey, page: 1 });
  const page = selection.key === refreshKey ? selection.page : 1;
  const [sort,setSort]=useState<TableSort | null>(null);
  const [retry, setRetry] = useState(0);
  const [data, setData] = useState<{ rows: ReportDocumentRow[]; total: number; key: string } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const key = `${refreshKey}:${page}:${retry}:${sort?.column}:${sort?.direction}`;
  useEffect(() => {
    let active = true;
    setError(null);
    getSavedReportDocuments(page,sort ?? undefined).then(response => {
      if (!active) return;
      if (response.ok) setData({ rows: response.rows, total: response.total, key });
      else setError(response.error);
    }).catch(() => { if (active) setError("Saved reports could not be loaded. Please try again."); });
    return () => { active = false; };
  }, [page, key, sort]);
  const loaded = data?.key === key;
  return <section aria-labelledby="saved-report-documents-title" className="space-y-4 border-t pt-5">
    <h3 id="saved-report-documents-title" className="font-radio-canada text-lg font-semibold text-[#203264]">Saved Reports</h3>
    {error ? <div role="alert" className="text-sm text-red-700">{error}<Button type="button" variant="outline" size="sm" className="ml-3" onClick={() => setRetry(value => value + 1)}>Retry</Button></div> : !loaded ? <ListLoadingBoundary busy title="Loading saved reports..."><Skeleton className="h-32 w-full" aria-label="Loading report documents" /></ListLoadingBoundary> : !data.rows.length ? <EmptyState title="No report documents" description="Generate AI Insights to save your first report document." /> : <>
      <div className="flex justify-end sm:hidden"><TableSortMenu sort={sort} onChange={value=>{setSort(value);setSelection({key:refreshKey,page:1});}} columns={["Report","Created"]} label="Sort saved reports" /></div>
      <Table mobileCards mobileLabels={["Report","Created"]} mobileSortInToolbar aria-label="Saved report documents" serverSorted sort={sort} onSortChange={value=>{setSort(value);setSelection({key:refreshKey,page:1});}}>
        <TableHeader><TableRow><TableHead>Report</TableHead><TableHead>Created</TableHead></TableRow></TableHeader>
        <TableBody>{data.rows.slice(0,5).map(row => <TableRow key={row.id} mobile={{title:row.title,subtitle:new Intl.DateTimeFormat("en-PH",{dateStyle:"medium",timeZone:"Asia/Manila"}).format(new Date(row.created_at)),href:`/api/reports/documents/${row.id}`,linkLabel:"Open Report",external:true}}>
          <TableCell className="max-w-lg"><a className="line-clamp-2 rounded-sm text-sm font-medium text-[#365FA6] underline-offset-4 hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2" href={`/api/reports/documents/${row.id}`} target="_blank" rel="noopener noreferrer" title={row.title}>{row.title}</a></TableCell>
          <TableCell className="whitespace-nowrap text-xs text-slate-500"><time dateTime={row.created_at}>{new Intl.DateTimeFormat("en-PH", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Manila" }).format(new Date(row.created_at))}</time></TableCell>
        </TableRow>)}</TableBody>
      </Table>
      <Pagination label="Report documents pagination" page={page} pageSize={5} total={data.total} noun="documents" onPageChange={page => setSelection({ key: refreshKey, page })} />
    </>}
  </section>;
}
