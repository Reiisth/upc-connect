"use client";
import { FeedbackMessage } from "@/components/ui/feedback-message";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { CheckCircle2, XCircle } from "lucide-react";
import { ConfirmActionModal } from "@/components/ui/confirm-action-modal";
import { Button } from "@/components/ui/button";
import { TableActionButton } from "@/components/ui/table-action-button";
import { finishService, previewServiceCompletion } from "./actions";
export default function ServiceLifecycleActions({id,status,toolbar=false}:{id:string;status:string;toolbar?:boolean}) {
 const [target,setTarget]=useState<"completed"|"cancelled"|null>(null);
 const [summary,setSummary]=useState<Awaited<ReturnType<typeof previewServiceCompletion>>|null>(null);
 const [error,setError]=useState("");const [pending,start]=useTransition();const router=useRouter();
 if (status!=="scheduled"&&status!=="ongoing") return null;
 const reviewCompletion=()=>{setError("");setSummary(null);start(async()=>{try{setSummary(await previewServiceCompletion(id));setTarget("completed");}catch(e){setError(e instanceof Error?e.message:"Unable to review attendance.");}});};
 const reviewCancellation=()=>{setError("");setTarget("cancelled");};
 return <>
  <div className="flex flex-wrap items-center gap-3">
    {toolbar ? <>
      {status==="ongoing"&&<Button type="button" variant="outline" loading={pending&&target===null} disabled={pending} onClick={reviewCompletion}><CheckCircle2 aria-hidden="true" />{pending&&target===null?"Reviewing attendance...":"Complete Service"}</Button>}
      <Button type="button" variant="destructive" disabled={pending} onClick={reviewCancellation}><XCircle aria-hidden="true" />Cancel Service</Button>
    </> : <>
      {status==="ongoing"&&<TableActionButton type="button" data-keep-menu-open icon={<CheckCircle2 />} disabled={pending} onClick={reviewCompletion}>{pending&&target===null?"Reviewing attendance...":"Complete service"}</TableActionButton>}
      <TableActionButton type="button" variant="danger" icon={<XCircle />} disabled={pending} onClick={reviewCancellation}>Cancel service</TableActionButton>
    </>}
  </div>
  {error&&<FeedbackMessage>{error}</FeedbackMessage>}
  <ConfirmActionModal open={target!==null} title={target==="completed"?"Complete Service?":"Cancel Service?"}
    description={target==="completed"
      ? "A completed service cannot be reverted or permanently deleted. Attendance becomes read-only and this service will count in attendance calculations."
      : "Cancel this service? This cannot be undone here. Attendance becomes read-only and the recorded history is preserved, but does not count in attendance calculations."}
    confirmLabel={target==="completed"?"Complete Service":"Cancel Service"}
    destructive={target==="cancelled"||(target==="completed"&&summary?.present===0)} loading={pending}
    onClose={()=>{if(!pending)setTarget(null);}}
    onConfirm={()=>{if(!target||(target==="completed"&&!summary))return;start(async()=>{try{await finishService(id,target);setTarget(null);router.refresh();}catch(e){setTarget(null);setError(e instanceof Error?e.message:"Unable to update Service.");}});}}>
    {target==="completed"&&summary&&<div className="space-y-3">
      <dl className="grid grid-cols-2 gap-3 rounded-xl bg-slate-50 p-3 text-sm">
        {[["Service",summary.name],["Date",new Date(`${summary.serviceDate}T00:00:00+08:00`).toLocaleDateString("en-PH",{timeZone:"Asia/Manila",dateStyle:"medium"})],["Branch",summary.branchName],["Recorded member check-ins",summary.present]].map(([label,value])=><div key={label}><dt className="text-xs text-slate-500">{label}</dt><dd className="font-semibold text-[#203264]">{value}</dd></div>)}
      </dl>
      {summary.present===0&&<p role="alert" className="rounded-xl border border-amber-300 bg-amber-50 p-3 text-sm font-semibold text-amber-950">No member check-ins have been recorded. Completing this service will still count it in members’ attendance calculations, including service totals and eligible inactivity weeks. Eligible members without an attendance record will be marked Absent. This cannot be reverted or deleted.</p>}
      <p className="text-sm text-slate-600">{summary.missing} eligible members have no attendance record and will be marked Absent. Recorded entries: {summary.present} Present, {summary.excused} Excused, {summary.absent} Absent. Counts are checked again when you confirm.</p>
    </div>}
  </ConfirmActionModal>
 </>;
}
