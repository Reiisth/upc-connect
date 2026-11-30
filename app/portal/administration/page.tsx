import { Suspense } from "react";
import { Building2,Network,CalendarDays,SlidersHorizontal,ShieldCheck,FileUp,Download,Activity,ArrowUpRight } from "lucide-react";
import { hasPermission,type PermissionKey } from "@/lib/permissions";
import { getAdministrationHubPermissions } from "./access";
import { ClickableCard } from "@/components/ui/clickable-card";
import { BranchCard } from "@/components/ui/branch-card";
import { PageHeader } from "@/components/ui/page-header";
import { PageContainer } from "@/components/ui/page-container";
import { PageSkeleton } from "@/components/ui/page-skeleton";

const groups=[
 {title:"Data & activity",items:[
  {label:"Historical Imports",description:"Preview and add records from Excel or CSV.",href:"/portal/administration/imports",icon:FileUp,permissions:["administration.import_data"]},
  {label:"Data Exports",description:"Download branch records as Excel or CSV.",href:"/portal/administration/exports",icon:Download,permissions:["administration.export_data"]},
  {label:"System Activity",description:"Review page activity and recorded changes.",href:"/portal/administration/logs",icon:Activity,permissions:["administration.logs.view"]},
 ]},
 {title:"Church setup",items:[
  {label:"Church Branches",description:"Manage branch information and availability.",href:"/portal/administration/branches",icon:Building2,permissions:["branches.view"]},
  {label:"Church Departments",description:"Organize the church-wide department list.",href:"/portal/administration/departments",icon:Network,permissions:["departments.view","departments.manage"]},
  {label:"Service Types",description:"Manage service names and availability.",href:"/portal/administration/service-types",icon:CalendarDays,permissions:["service_types.view","service_types.manage"]},
 ]},
 {title:"Access & profiles",items:[
  {label:"Roles & Permissions",description:"Review roles and control system access.",href:"/portal/administration/roles",icon:ShieldCheck,permissions:["roles.view"]},
  {label:"Profile Fields",description:"Configure the information in member profiles.",href:"/portal/administration/profile-fields",icon:SlidersHorizontal,permissions:["administration.view"]},
 ]},
];
export default function AdministrationPage(){return <Suspense fallback={<PageSkeleton showHeader={false} kind="profiles" metrics={0} label="administration"/>}><Content/></Suspense>;}
async function Content(){
 const permissions=await getAdministrationHubPermissions();
 return <PageContainer><BranchCard/><div className="space-y-4"><PageHeader variant="overview" title="Administration"/>
 {groups.map(group=>{const items=group.items.filter(item=>item.permissions.some(permission=>hasPermission(permissions,permission as PermissionKey)));return items.length>0&&<section key={group.title} className="space-y-3" aria-label={group.title}>
  <h2 className="text-sm font-semibold tracking-wide text-slate-500">{group.title}</h2>
  <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">{items.map(item=><ClickableCard key={item.href} href={item.href} className="group min-w-0">
   <div className="flex items-start gap-3"><item.icon aria-hidden="true" className="mt-0.5 h-5 w-5 shrink-0 text-[#5D94E8]"/><div className="min-w-0 flex-1"><h3 className="font-semibold text-[#203264]">{item.label}</h3><p className="mt-1 text-sm leading-relaxed text-slate-500">{item.description}</p></div><ArrowUpRight aria-hidden="true" className="h-4 w-4 shrink-0 text-slate-400 transition group-hover:text-[#365FA6]"/></div>
  </ClickableCard>)}</div>
 </section>;})}</div></PageContainer>;
}
