import { validAnalyticsDate } from "@/lib/analytics/date-range";
export const ACTIVITY_ACTIONS=['all','page.opened','data.exported','record.created','record.updated','record.archived','record.restored','record.deleted','account.signed_in','account.signed_out'] as const;
export type ActivityFilters={from:string;to:string;search:string;source:string;action:string;page:number;sort:string;branch?:string};
export function activityFilters(values:Record<string,string|string[]|undefined>,today:string):ActivityFilters{
 const value=(key:string,fallback:string)=>typeof values[key]==='string'?values[key] as string:fallback;
 const from=value('from',`${today.slice(0,7)}-01`),to=value('to',today),search=value('search','').trim(),source=value('source','all'),action=value('action','all'),page=Number(value('page','1')),sort=value('sort','newest');
 if(!validAnalyticsDate(from)||!validAnalyticsDate(to)||from>to||search.length>200||!['all','application','database','sample'].includes(source)||!ACTIVITY_ACTIONS.includes(action as typeof ACTIVITY_ACTIONS[number])||!Number.isSafeInteger(page)||page<1||page>2147483647||!['newest',...['when','actor','activity','branch','source'].flatMap(key=>[key+'_asc',key+'_desc'])].includes(sort))throw new Error('Choose valid activity dates and filters.');
 const branch=value('branch','');
 return{from,to,search,source,action,page,sort,...(branch ? {branch} : {})};
}
export function activityUrl({branch,...filters}:ActivityFilters,page=filters.page){const {page: _page,...criteria}=filters;const params=new URLSearchParams(criteria);if(page>1)params.set("page",String(page));if(branch)params.set('branch',branch);return '/portal/administration/logs?'+params.toString();}
export function activityLabel(action:string,resource:string){
 if(action==='data.exported')return 'Exported data';
 const names:Record<string,string>={financial_contributions:'contributions',attendance_records:'attendance',baptism_records:'baptisms',member_follow_ups:'follow-ups',member_migrations:'member movements',church_branches:'branches',member_field_definitions:'profile fields',user_roles:'account roles',user_branch_access:'branch access',account_members:'member links',role_permissions:'role permissions',historical_import_batches:'historical imports'};
 const noun=names[resource]??resource.replaceAll('_',' ');
 const verbs:Record<string,string>={'page.opened':'Opened','data.exported':'Exported','record.created':'Created','record.updated':'Updated','record.archived':'Archived','record.restored':'Restored','record.deleted':'Deleted','account.signed_in':'Signed in','account.signed_out':'Signed out'};
 return `${verbs[action]??action} ${noun}`;
}
