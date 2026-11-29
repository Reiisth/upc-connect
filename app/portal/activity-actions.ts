"use server";

import { getCurrentUser } from "@/lib/auth";
import type { PermissionKey } from "@/lib/permissions";
import { recordSystemActivity } from "@/lib/activity/server";

const modules:Record<string,{resource:string;permission:PermissionKey}>={
 reports:{resource:"dashboard",permission:"reports.view"},members:{resource:"members",permission:"members.view"},
 services:{resource:"services",permission:"services.view"},attendance:{resource:"attendance",permission:"attendance.view"},
 baptisms:{resource:"baptisms",permission:"baptisms.view"},contributions:{resource:"contributions",permission:"contributions.view"},
 inactivity:{resource:"inactivity",permission:"inactivity.view"},"follow-ups":{resource:"follow_ups",permission:"follow_ups.view"},
 administration:{resource:"administration",permission:"administration.view"},accounts:{resource:"accounts",permission:"accounts.view"},
 profile:{resource:"profile",permission:"profile.view"},account:{resource:"account",permission:"profile.view"},
};

/** Telemetry is actor-bound and stores module names, never URLs or query/PII. */
export async function recordPortalPageView(pathname:string,branchIds:string[] = []) {
  if(typeof pathname!=="string"||pathname.length>300||!/^\/portal\/[a-z-]+(?:\/[a-zA-Z0-9-]+)*$/.test(pathname))return;
  const activityModule=modules[pathname.split("/")[2]];if(!activityModule)return;
  if(!Array.isArray(branchIds)||branchIds.length>100||branchIds.some(id=>typeof id!=='string'||!/^[-a-f0-9]{36}$/i.test(id)))return;
  const user=await getCurrentUser();if(!user)return;
  // The RPC rechecks active account, module permission and every supplied
  // branch together. Client context never grants access or selects an actor.
  const resource=pathname==='/portal/administration/exports'?'exports':pathname==='/portal/administration/logs'?'activity':activityModule.resource;
  await recordSystemActivity(user.id,[...new Set(branchIds)],"page.opened",resource);
}
