import "server-only";
import { Buffer } from "node:buffer";
import ExcelJS from "exceljs";
import { requirePermission } from "@/lib/permissions-server";
import { getBaptismViewTypes } from "@/lib/baptism-view-scope";
import { hasPermission } from "@/lib/permissions";
import { getPortalBranchContext } from "@/lib/portal-branch-server";
import { createAdminClient } from "@/lib/supabase/admin";
import { recordSystemActivity } from "@/lib/activity/server";
import { validAnalyticsDate } from "@/lib/analytics/date-range";
import { cutoffDate, recordsCutoff } from "@/lib/records-cutoff";
import { EXPORT_CATALOG,MAX_EXPORT_ROWS,isExportKind,type ExportKind } from "./catalog";

type ExportRow=Record<string,string|number|boolean|null>;
const sources:Record<ExportKind,{table:string;columns:string;date:string;branch:string}>={
 members:{table:"members",columns:"id,first_name,middle_name,last_name,birth_date,gender,phone_number,member_status,account_status,profile_status,created_at,church_branch_id,department_id,zone,position,first_attendance_date,street_address,barangay,city,province,country,civil_status,wedding_anniversary,is_archived,departed_at",date:"created_at",branch:"church_branch_id"},
 services:{table:"services",columns:"id,name,service_type,service_date,start_time,ended_at,status,notes,church_branch_id,created_at",date:"service_date",branch:"church_branch_id"},
 attendance:{table:"attendance_records",columns:"id,member_id,service_id,attendance_status,check_in_time,method,notes,recorded_by,created_at,service:services!inner(church_branch_id,name,service_date)",date:"service.service_date",branch:"service.church_branch_id"},
 baptisms:{table:"baptism_records",columns:"id,member_id,baptism_type,baptism_date,church_branch_id,officiated_by,location,notes,recorded_by,created_at",date:"baptism_date",branch:"church_branch_id"},
 contributions:{table:"financial_contributions",columns:"id,contributor_type,member_id,visitor_name,service_id,deleted_service_name,contribution_type,amount,contribution_date,payment_method,church_branch_id,notes,recorded_by,created_at",date:"contribution_date",branch:"church_branch_id"},
 follow_ups:{table:"member_follow_ups",columns:"id,member_id,follow_up_date,method,outcome,next_follow_up_date,followed_up_by,notes,created_by,church_branch_id,created_at",date:"follow_up_date",branch:"church_branch_id"},
 migrations:{table:"member_migrations",columns:"id,member_id,member_name,kind,from_branch_id,to_branch_id,from_branch_name,to_branch_name,recorded_at,recorded_by",date:"recorded_at",branch:"movement"},
};

export function safeCsvCell(value:unknown){const text=value==null?"":String(value);const safe=/^[\s\uFEFF]*[=+\-@]/.test(text)&&!/^[-]?\d+(?:\.\d+)?$/.test(text)?"'"+text:text;return `"${safe.replaceAll('"','""')}"`;}

export async function makeDataExport(input:{kind:unknown;format:unknown;from:unknown;to:unknown;branch?:unknown}) {
 if(!isExportKind(input.kind)||!['csv','xlsx'].includes(String(input.format))||typeof input.from!=="string"||typeof input.to!=="string"||
  input.from&&!validAnalyticsDate(input.from)||input.to&&!validAnalyticsDate(input.to)||input.from&&input.to&&input.from>input.to)throw new Error("Choose a record type, format and valid date range.");
 const kind=input.kind,format=String(input.format),from=input.from,to=input.to ? cutoffDate(input.to) : recordsCutoff() ?? "";
 if(from && to && from>to)throw new Error(`Choose an export start date on or before ${to}.`);
 const access=await requirePermission("administration.export_data");
 if(!hasPermission(access.permissions,EXPORT_CATALOG[kind].permission))throw new Error("Your account cannot export this record type.");
 const context=await getPortalBranchContext();
 const selected=context.branchId??input.branch;
 const branches=context.branches.filter(b=>selected===undefined||selected===null||b.id===selected),ids=branches.map(b=>b.id);
 if(!ids.length)throw new Error("No branches are available for this export.");
 const includeServiceCounts=kind==='services'&&hasPermission(access.permissions,'attendance.view');
 const baseSource=sources[kind];
 const source=includeServiceCounts
  ? {...baseSource,columns:baseSource.columns+',present_count,excused_count,absent_count'}
  : baseSource;
 const admin=createAdminClient(),rows:ExportRow[]=[],started=new Date().toISOString();
 let cursor:string|undefined;
 for(;;){
  let query=admin.from(source.table).select(source.columns).order('id').limit(1000);
  if(source.branch==='movement')query=query.or(`from_branch_id.in.(${ids.join(',')}),to_branch_id.in.(${ids.join(',')})`);
  else query=query.in(source.branch,ids);
  if(kind==='baptisms')query=query.in('baptism_type',getBaptismViewTypes(access.permissions));
  if(cursor)query=query.gt('id',cursor);
  if(source.date==='created_at'||source.date==='recorded_at'){
   if(from)query=query.gte(source.date,`${from}T00:00:00+08:00`);
   if(to)query=query.lt(source.date,new Date(Date.parse(`${to}T00:00:00+08:00`)+86400000).toISOString());
  }else{if(from)query=query.gte(source.date,from);if(to)query=query.lte(source.date,to);}
  if(kind!=='migrations')query=query.or(`created_at.is.null,created_at.lte.${started}`);
  const {data,error}=await query;if(error)throw new Error("Export records could not be loaded. Try again.");
  const liveCounts = new Map<string, {present_count:number;excused_count:number;absent_count:number}>();
  if(includeServiceCounts){
   const liveIds=(data??[]).map(entry=>entry as unknown as {id:string;status:string})
    .filter(entry=>entry.status!=='completed').map(entry=>entry.id);
   for(let offset=0;offset<liveIds.length;offset+=100){
    const {data:live,error:liveError}=await admin.from('services')
     .select('id,present:attendance_records(count),excused:attendance_records(count),absent:attendance_records(count)')
     .in('id',liveIds.slice(offset,offset+100)).in('church_branch_id',ids)
     .eq('present.attendance_status','present').eq('excused.attendance_status','excused').eq('absent.attendance_status','absent');
    if(liveError)throw new Error('Service attendance counts could not be loaded. Try again.');
    for(const service of live??[]){
     liveCounts.set(service.id,{
      present_count:service.present?.[0]?.count??0,
      excused_count:service.excused?.[0]?.count??0,
      absent_count:service.absent?.[0]?.count??0,
     });
    }
   }
  }
  for(const entry of data??[]){
   const record=entry as unknown as Record<string,unknown>,row:ExportRow={};
   for(const [key,value] of Object.entries(record)){
    if(key==='cutoff_service')continue;
    if(key==='service'){const service=(Array.isArray(value)?value[0]:value) as Record<string,string>|null;if(service){row.church_branch_id=service.church_branch_id;row.service_name=service.name;row.service_date=service.service_date;}}
    else row[key]=value as ExportRow[string];
   }
   if(includeServiceCounts&&record.status!=='completed'){
    const counts=liveCounts.get(String(record.id));
    if(!counts)throw new Error('A service changed during export. Try again.');
    Object.assign(row,counts);
   }
   if(kind==='contributions')row.amount=Number(record.amount).toFixed(2);
   if(kind==='migrations'){
    // A branch-scoped export retains its side of a movement without disclosing
    // the inaccessible branch's identifier.
    if(row.from_branch_id&&!ids.includes(String(row.from_branch_id))){row.from_branch_id=null;row.from_branch_name='Outside accessible branches';}
    if(row.to_branch_id&&!ids.includes(String(row.to_branch_id))){row.to_branch_id=null;row.to_branch_name='Outside accessible branches';}
   }
   if(row.church_branch_id)row.branch_name=branches.find(b=>b.id===row.church_branch_id)?.name??null;
   rows.push(row);
  }
  if(rows.length>MAX_EXPORT_ROWS)throw new Error(`This selection exceeds ${MAX_EXPORT_ROWS.toLocaleString('en-PH')} records. Choose a smaller date range.`);
  if(!data?.length||data.length<1000)break;
  cursor=String((data.at(-1) as unknown as {id:string}).id);
 }
 const columns=rows.length?Object.keys(rows[0]):source.columns.replace(/,service:.+$/,'').split(',');
 let bytes:Buffer;
 if(format==='csv')bytes=Buffer.from('\uFEFF'+columns.map(safeCsvCell).join(',')+'\r\n'+rows.map(row=>columns.map(key=>safeCsvCell(row[key])).join(',')).join('\r\n'),'utf8');
 else{
  const workbook=new ExcelJS.Workbook();workbook.creator='UPC Connect';workbook.created=new Date(started);
  const sheet=workbook.addWorksheet(EXPORT_CATALOG[kind].label.slice(0,31));sheet.columns=columns.map(key=>({header:key,key,width:key.includes('name')||key==='notes'?30:24,style:{numFmt:'@'}}));
  sheet.addRows(rows);sheet.views=[{state:'frozen',ySplit:1}];sheet.getRow(1).font={bold:true,color:{argb:'FF203264'}};sheet.getRow(1).fill={type:'pattern',pattern:'solid',fgColor:{argb:'FFEEF3FB'}};sheet.autoFilter={from:{row:1,column:1},to:{row:1,column:columns.length}};
  bytes=Buffer.from(await workbook.xlsx.writeBuffer());
 }
 await recordSystemActivity(access.user.id,ids,'data.exported','exports',{kind,format,rows:rows.length,from:from||null,to:to||null});
 return{bytes,fileName:`upc-connect-${kind}-${from||'all'}-${to||'dates'}.${format}`,rows:rows.length,format};
}
