import type { PermissionKey } from "@/lib/permissions";
export const EXPORT_KINDS=["members","services","attendance","baptisms","contributions","follow_ups","migrations"] as const;
export type ExportKind=typeof EXPORT_KINDS[number];
export const MAX_EXPORT_ROWS=25000;
export const EXPORT_CATALOG:Record<ExportKind,{label:string;permission:PermissionKey;description:string}>={
 members:{label:"Members",permission:"members.view",description:"Member profiles and church information."},
 services:{label:"Services",permission:"services.view",description:"Service schedules, types and status."},
 attendance:{label:"Attendance",permission:"attendance.view",description:"Recorded attendance and member/service references."},
 baptisms:{label:"Baptisms",permission:"baptisms.view",description:"Water and Holy Ghost baptism records."},
 contributions:{label:"Contributions",permission:"contributions.view",description:"Financial records with exact peso amounts."},
 follow_ups:{label:"Follow-ups",permission:"follow_ups.view",description:"Follow-up dates, outcomes and notes."},
 migrations:{label:"Member movements",permission:"members.view",description:"Transfers, departures and returns."},
};
export function isExportKind(value:unknown):value is ExportKind{return typeof value==="string"&&EXPORT_KINDS.includes(value as ExportKind);}
