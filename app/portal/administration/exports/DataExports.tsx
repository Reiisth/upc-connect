"use client";
import { useState } from "react";
import { Download,FileSpreadsheet } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Select } from "@/components/ui/select";
import { Input } from "@/components/ui/input";
import { FormField } from "@/components/ui/form-field";
import { PageBranchFilter, usePageBranchFilter } from "@/components/ui/page-branch-filter";
import { FeedbackMessage } from "@/components/ui/feedback-message";
import { EXPORT_CATALOG,MAX_EXPORT_ROWS,type ExportKind } from "@/lib/data-exports/catalog";

export default function DataExports({kinds}:{kinds:ExportKind[]}){
 const { localBranch, setBranch } = usePageBranchFilter();
 const [kind,setKind]=useState<ExportKind>(kinds[0]??'members'),[format,setFormat]=useState('xlsx'),[from,setFrom]=useState(''),[to,setTo]=useState(''),[pending,setPending]=useState(false),[error,setError]=useState(''),[success,setSuccess]=useState('');
 return <Card className="space-y-5 p-4 sm:p-6"><div className="flex items-start gap-3"><FileSpreadsheet className="mt-0.5 h-5 w-5 text-[#5D94E8]" aria-hidden="true"/><h2 className="font-semibold text-[#203264]">Export records</h2></div>
 <form aria-label="Export system data" className="space-y-4" onSubmit={async event=>{event.preventDefault();if(pending)return;setPending(true);setError('');setSuccess('');try{
  const data=new FormData();data.set('kind',kind);data.set('format',format);data.set('from',from);data.set('to',to);
  if(localBranch!=='all')data.set('branch',localBranch);
  const response=await fetch('/api/administration/exports',{method:'POST',body:data,credentials:'same-origin'});
  if(response.redirected||!response.headers.get('content-type')?.match(/text\/csv|spreadsheetml/)){
   if(response.headers.get('content-type')?.includes('application/json')){const result=await response.json();throw new Error(result.error??'Export could not be completed.');}
   throw new Error('Your session or export access has changed. Refresh the page and try again.');
  }
  if(!response.ok)throw new Error('Export could not be completed.');
  const blob=await response.blob(),url=URL.createObjectURL(blob),link=document.createElement('a');link.href=url;link.download=response.headers.get('content-disposition')?.match(/filename="([^"]+)"/)?.[1]??`records.${format}`;link.click();setTimeout(()=>URL.revokeObjectURL(url),1000);setSuccess(`${Number(response.headers.get('x-export-rows')??0).toLocaleString('en-PH')} records exported.`);
 }catch(e){setError(e instanceof Error?e.message:'Export could not be completed.');}finally{setPending(false);}}}>
 <fieldset disabled={pending||!kinds.length} className="grid gap-4 sm:grid-cols-2">
  <PageBranchFilter value={localBranch} onChange={setBranch} />
  <FormField label="Record type" htmlFor="export-kind"><Select id="export-kind" value={kind} onChange={e=>setKind(e.target.value as ExportKind)}>{kinds.map(value=><option key={value} value={value}>{EXPORT_CATALOG[value].label}</option>)}</Select></FormField>
  <FormField label="File format" htmlFor="export-format"><Select id="export-format" value={format} onChange={e=>setFormat(e.target.value)}><option value="xlsx">Excel workbook (.xlsx)</option><option value="csv">CSV (.csv)</option></Select></FormField>
  <FormField label="From (optional)" htmlFor="export-from"><Input id="export-from" type="date" max={to||undefined} value={from} onChange={e=>setFrom(e.target.value)}/></FormField>
  <FormField label="To (optional)" htmlFor="export-to"><Input id="export-to" type="date" min={from||undefined} value={to} onChange={e=>setTo(e.target.value)}/></FormField>
 </fieldset>
 <p className="text-xs leading-relaxed text-slate-500">{kind==='members'?'Dates filter member registration.':kind==='attendance'?'Dates filter the service date.':kind==='baptisms'?'A date range excludes baptisms with no recorded date.':'Dates filter the recorded event date.'} Leave dates blank for all available records. Up to {MAX_EXPORT_ROWS.toLocaleString('en-PH')} records per file.</p>
 {error&&<FeedbackMessage>{error}</FeedbackMessage>}{success&&<FeedbackMessage variant="success">{success}</FeedbackMessage>}
 <Button type="submit" loading={pending} disabled={pending||!kinds.length}><Download/>{pending?'Preparing download...':'Export data'}</Button>
 </form></Card>;
}
