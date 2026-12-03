"use client";
import { BranchCard } from "@/components/ui/branch-card";
import { FeedbackMessage } from "@/components/ui/feedback-message";

import { ArrowDownRight, ArrowRight, ArrowUpRight } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { ListMetricCard } from "@/components/ui/list-metric-card";
import { ListLoadingBoundary } from "@/components/ui/list-loading-boundary";
import { FormField } from "@/components/ui/form-field";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import ReportChart from "@/app/portal/reports/ReportChart";
import ScopedReportChart from "@/app/portal/reports/ScopedReportChart";
import { formatReportNumber } from "@/app/portal/reports/presentation";
import { ATTENDANCE_COLORS, attendanceChartMode, type AttendanceComparison, type AttendanceDashboardData } from "@/lib/attendance-dashboard-model";
import { refreshAttendanceDashboard } from "./dashboard-actions";

type Props={introduction?:React.ReactNode;dateFilter?:string;onDateChange?:(value:string)=>void;search?:string;serviceType?:string;initial:AttendanceDashboardData;branches:{id:string;name:string}[];branchFilter:string};
export default function AttendanceMiniDashboard({introduction,initial,branches,branchFilter,dateFilter,onDateChange,search="",serviceType="all"}:Props){
 const [date,setDate]=useState("");const [data,setData]=useState(initial);const [error,setError]=useState("");const [retry,setRetry]=useState(0);const sequence=useRef(0);const seed=useRef(initial);
 const activeDate=dateFilter??date;
 const changeDate=onDateChange??setDate;
 const serviceSearch=search.trim().slice(0,100);
 const matches=(value:AttendanceDashboardData)=>value.branchId===branchId&&value.date===selectedDate&&(value.serviceSearch??"")===serviceSearch&&(value.serviceType??"all")===serviceType;
 const branchId=branchFilter==="all"?null:branchFilter,selectedDate=activeDate||null;
 useEffect(()=>{
   const request=++sequence.current;const refreshed=seed.current!==initial;seed.current=initial;
   setError("");
   if(refreshed && matches(initial)){setData(initial);return;}
   if(!refreshed&&matches(data)&&!retry)return;
   let active=true;
   refreshAttendanceDashboard(branchId,selectedDate,{search:serviceSearch,type:serviceType}).then(value=>{if(active&&sequence.current===request)setData(value);})
     .catch(()=>{if(active&&sequence.current===request)setError("Unable to load this dashboard context. Try again.");});
   return ()=>{active=false;};
   // Data is a response, not a filter dependency; avoid refetch loops.
   // eslint-disable-next-line react-hooks/exhaustive-deps
 },[branchId,selectedDate,serviceSearch,serviceType,retry,initial]);
 const current=matches(data);
 const latest=data.latest,mode=attendanceChartMode(selectedDate,branchId,branchId?1:branches.length);
 const present=latest?.present??null;
 const branchName=!branchId&&branches.length===1?branches[0].name:branchId?branches.find(branch=>branch.id===branchId)?.name??"Selected branch":"All authorized branches";
 const metrics=[
   {comparison:data.latestComparison,label:"Latest Service Attendance",value:formatReportNumber(present,0),note:latest?`${latest.name} · ${latest.serviceDate}`:"No Service with attendance records."},
   {comparison:data.averageComparison,label:"Average Attendance",value:formatReportNumber(data.average),note:null},
   {label:serviceSearch||serviceType!=="all"||selectedDate?"Members with Records":"Total Members",value:formatReportNumber(data.totalMembers,0),note:null},
 ];
 const counts=data.byBranch[0];
 const dayTotal=data.byBranch.reduce((sum,row)=>sum+row.present+row.excused+row.absent,0);
 const trendChart = (trend: AttendanceDashboardData["trend"]) => ({
   labels: trend.map(point => new Intl.DateTimeFormat("en-PH", { month: "short", timeZone: "UTC" }).format(new Date(`${point.period}T00:00:00Z`))),
   series: [{ label: "Present", color: ATTENDANCE_COLORS.present, values: trend.map(point => point.present) }],
 });
 return <section aria-label="Attendance mini dashboard" className="space-y-3 tabular-nums">
  <BranchCard branches={branches} range={{from:activeDate,to:activeDate,label:"Service date",controls:(  <div className="grid grid-cols-[minmax(0,1fr)_auto] items-end gap-3 sm:flex sm:flex-wrap">
   <FormField label="Service Date" htmlFor="attendance-dashboard-date" className={`min-w-0 sm:flex-1 sm:max-w-[190px] ${activeDate ? "" : "col-span-2"}`}><Input id="attendance-dashboard-date" aria-label="Filter attendance by service date" type="date" value={activeDate} onChange={e=>changeDate(e.target.value)} /></FormField>
   {activeDate&&<Button variant="outline" type="button" onClick={()=>changeDate("")}>Clear date</Button>}
  </div>)}} />
  {introduction}

  {error?<FeedbackMessage className="flex items-center gap-3">{error}<Button variant="outline" onClick={()=>setRetry(value=>value+1)}>Retry</Button></FeedbackMessage>:!current?<ListLoadingBoundary busy title="Updating attendance..."><div aria-label="Updating Attendance dashboard"><Skeleton className="h-24 w-full"/><Skeleton className="mt-3 h-[260px] w-full"/></div></ListLoadingBoundary>:<>
   <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">{metrics.map(metric=><ListMetricCard key={metric.label} label={metric.label} value={metric.value} featured={metric.label==="Latest Service Attendance"} className={metric.label==="Latest Service Attendance"?"col-span-2 sm:col-span-1":""}>{metric.comparison!==undefined&&<ComparisonTicker comparison={metric.comparison}/>}{metric.note&&<p className="mt-2 text-xs text-slate-500">{metric.note}</p>}</ListMetricCard>)}</div>
   {mode==="line"?<ScopedReportChart key={JSON.stringify([branchId, serviceSearch, serviceType])} appearance="attendance" compact kind="line" title="Attendance Trend" description="Recent six calendar months through today · Present records at Ongoing / Completed host Services."
    {...trendChart(data.trend)} branches={branchId ? [] : branches.map(({id, name}) => ({ id, name, labels: [], series: [] }))}
    loadBranchAction={async id => trendChart((await refreshAttendanceDashboard(id, null, { search: serviceSearch, type: serviceType })).trend)}
    emptyMessage="No Present attendance records in this period."/>:
    mode==="stacked"?<ReportChart appearance="attendance" compact stacked kind="bar" title="Attendance by Branch" description={`Recorded attendance across all qualifying host Services on ${selectedDate}.`} labels={data.byBranch.map(row=>row.name)} series={(["present","excused","absent"] as const).map(status=>({color:ATTENDANCE_COLORS[status],label:status[0].toUpperCase()+status.slice(1),values:data.byBranch.map(row=>row[status])}))} emptyMessage="No attendance records for this date."/>:
    <ReportChart appearance="attendance" compact categoryColors={[ATTENDANCE_COLORS.present,ATTENDANCE_COLORS.excused,ATTENDANCE_COLORS.absent]} kind="doughnut" centerValue={dayTotal} title="Attendance Breakdown" description={`All qualifying Services in ${branchName} on ${selectedDate}. Recorded statuses only.`} labels={["Present","Excused","Absent"]} series={[{label:"Records",values:[counts?.present??0,counts?.excused??0,counts?.absent??0]}]} emptyMessage="No attendance records for this date."/>}
  </>}
 </section>;
}

function ComparisonTicker({comparison}:{comparison?:AttendanceComparison}){
 const percent=comparison?.percent;
 const Icon=percent==null||percent===0?ArrowRight:percent>0?ArrowUpRight:ArrowDownRight;
 const color=percent==null||percent===0?"text-slate-500":percent>0?"text-emerald-700":"text-rose-700";
 return <p className={`mt-2 flex items-center gap-1.5 text-sm font-semibold ${color}`} aria-label={`Attendance comparison: ${percent==null?comparison?.label??"No previous comparison":`${percent>0?"up":percent<0?"down":"unchanged"} ${Math.abs(percent)}% ${comparison?.label}`}`}><Icon aria-hidden="true" className="h-4 w-4 shrink-0"/>{percent==null?comparison?.label??"No previous comparison":`${Math.abs(percent)}% ${comparison?.label}`}</p>;
}
