import { Suspense } from "react";
import Link from "@/components/ui/intent-link";
import { requirePermission } from "@/lib/permissions-server";
import { manilaDate } from "@/lib/inactivity/calculate";
import { formatManilaTimestamp } from "@/lib/manila-time";
import { getPortalBranchId } from "@/lib/portal-branch-server";
import { loadSystemActivity } from "@/lib/activity/read";
import { ACTIVITY_ACTIONS,activityFilters,activityLabel,activityUrl } from "@/lib/activity/filters";
import { BranchCard } from "@/components/ui/branch-card";
import { PageContainer } from "@/components/ui/page-container";
import { PageHeader } from "@/components/ui/page-header";
import { PageSkeleton } from "@/components/ui/page-skeleton";
import { Table,TableHeader,TableHead,TableBody,TableRow,TableCell } from "@/components/ui/table";
import { TableToolbar,SearchInput } from "@/components/ui/table-toolbar";
import { PageBranchFilter } from "@/components/ui/page-branch-filter";
import { TableFilters } from "@/components/ui/table-filters";
import { Select } from "@/components/ui/select";
import { FormField } from "@/components/ui/form-field";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Pagination } from "@/components/ui/pagination";
import { FeedbackMessage } from "@/components/ui/feedback-message";

type Props={searchParams:Promise<Record<string,string|string[]|undefined>>};
export default function SystemLogsPage(props:Props){return <Suspense fallback={<PageSkeleton showHeader={false} kind="table" metrics={0} label="system activity"/>}><Content {...props}/></Suspense>;}
async function Content({searchParams}:Props){
 await requirePermission('administration.logs.view');
 let filters;try{filters=activityFilters(await searchParams,manilaDate(new Date()));}catch{return <PageContainer><BranchCard/><FeedbackMessage>Choose valid activity dates and filters.</FeedbackMessage><Button asChild><Link href="/portal/administration/logs">Reset filters</Link></Button></PageContainer>;}
 const showBranch = !(await getPortalBranchId());
 const columns = showBranch ? ["When", "User", "Activity", "Branch", "Source"] : ["When", "User", "Activity", "Source"];
 const data=await loadSystemActivity(filters),sourceLabels={application:'Application',database:'Record change',sample:'Sample activity'};
 return <PageContainer><BranchCard range={{from:filters.from,to:filters.to,controls:<form action="/portal/administration/logs" method="get" className="space-y-3"><input type="hidden" name="branch" value={filters.branch ?? ""}/><input type="hidden" name="source" value={filters.source}/><input type="hidden" name="search" value={filters.search}/><input type="hidden" name="action" value={filters.action}/><FormField label="From" htmlFor="logs-from"><Input id="logs-from" name="from" type="date" required defaultValue={filters.from} max={filters.to}/></FormField><FormField label="To" htmlFor="logs-to"><Input id="logs-to" name="to" type="date" required defaultValue={filters.to} min={filters.from}/></FormField><Button type="submit" size="sm">Apply dates</Button></form>}}/>
 <PageHeader title="System Activity" backHref="/portal/administration" backLabel="Back to Administration"/>
 <form action="/portal/administration/logs" method="get"><input type="hidden" name="from" value={filters.from}/><input type="hidden" name="to" value={filters.to}/><input type="hidden" name="sort" value={filters.sort}/>
 <TableToolbar><SearchInput name="search" defaultValue={filters.search} placeholder="Search users or activity..." aria-label="Search system activity"/>
 <TableFilters activeCount={[Boolean(filters.branch),filters.source!=='all',filters.action!=='all'].filter(Boolean).length}>
 <PageBranchFilter name="branch" defaultValue={filters.branch} />
 <FormField label="Source" htmlFor="logs-source"><Select id="logs-source" name="source" defaultValue={filters.source}><option value="all">All activity</option><option value="application">Application activity</option><option value="database">Record changes</option><option value="sample">Sample activity</option></Select></FormField>
 <FormField label="Activity" htmlFor="logs-action"><Select id="logs-action" name="action" defaultValue={filters.action}>{ACTIVITY_ACTIONS.map(action=><option key={action} value={action}>{action==='all'?'All actions':activityLabel(action,'').trim()}</option>)}</Select></FormField>
 </TableFilters><Button type="submit" size="sm" variant="outline">Apply</Button>{(filters.branch||filters.search||filters.source!=='all'||filters.action!=='all')&&<Button asChild variant="ghost" size="sm"><Link href={activityUrl({...filters,branch:undefined,search:'',source:'all',action:'all',page:1})}>Clear filters</Link></Button>}</TableToolbar></form>
 <Table mobileCards mobileLabels={columns} stickyColumn={1} serverSort={{keys:showBranch ? ['when','actor','activity','branch','source'] : ['when','actor','activity','source'],value:filters.sort}}>
 <TableHeader><TableRow><TableHead>When</TableHead><TableHead>User</TableHead><TableHead>Activity</TableHead>{showBranch && <TableHead>Branch</TableHead>}<TableHead>Source</TableHead></TableRow></TableHeader>
 <TableBody>{data.rows.length?data.rows.map(row=><TableRow key={row.id} mobile={{title:activityLabel(row.action,row.resource),subtitle:`${row.actor_name} · ${formatManilaTimestamp(row.occurred_at)}`,details:<p>{sourceLabels[row.source]}{showBranch && <> · {row.branch_name??'System-wide'}</>}</p>}}>
 <TableCell data-label="When" className="whitespace-nowrap"><time dateTime={row.occurred_at}>{formatManilaTimestamp(row.occurred_at)}</time></TableCell><TableCell data-label="User">{row.actor_name}</TableCell>
 <TableCell data-label="Activity"><details><summary className="cursor-pointer font-medium text-[#203264]">{activityLabel(row.action,row.resource)}</summary><dl className="mt-2 space-y-1 text-xs text-slate-500"><div><dt className="inline">Recorded: </dt><dd className="inline">{formatManilaTimestamp(row.recorded_at)}</dd></div>{row.entity_id&&<div><dt className="inline">Record: </dt><dd className="inline break-all">{row.entity_id}</dd></div>}{row.source==='sample'&&<div><dt className="inline">Provenance: </dt><dd className="inline">Generated sample activity; not verified historical usage.</dd></div>}{row.action==='data.exported'&&<div><dt className="inline">Export: </dt><dd className="inline">{String(row.details.kind??'records').replaceAll('_',' ')} / {String(row.details.format??'').toUpperCase()} / {Number(row.details.rows??0).toLocaleString('en-PH')} records</dd></div>}{Array.isArray(row.details.changedFields)&&<div>Changed: {row.details.changedFields.map(String).join(', ')}</div>}</dl></details></TableCell>
 {showBranch && <TableCell data-label="Branch">{row.branch_name??'System-wide'}</TableCell>}<TableCell data-label="Source">{sourceLabels[row.source]}</TableCell></TableRow>):<TableRow><TableCell colSpan={columns.length}><p className="py-6 text-center text-sm text-slate-500">No activity matches these filters.</p></TableCell></TableRow>}</TableBody></Table>
 <Pagination label="System activity pagination" page={data.page} pageSize={20} total={data.total} noun="events" hrefForPage={page=>activityUrl(filters,page)}/>
 </PageContainer>;
}
