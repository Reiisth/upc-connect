import { BranchIdentity } from "@/components/ui/branch-card";
import { ArrowUpRight, CalendarDays, ChevronDown, Clock3, FileText, MapPin, Radio } from "lucide-react";
import Link from "@/components/ui/intent-link";
import type { DashboardServiceOverview } from "@/lib/dashboard-services";
import { formatManilaTimestamp, serviceStartInstant } from "@/lib/manila-time";
import { StatusBadge } from "@/components/ui/status-badge";
import { formatServiceType } from "@/app/portal/services/types";
import { AnimatedDisclosure } from "@/components/ui/animated-disclosure";
import { Button } from "@/components/ui/button";

const serviceCardClass = "flex h-full min-w-0 flex-col gap-2 rounded-2xl border border-slate-200 bg-white p-3.5 shadow-sm";

export default function DashboardBranchOverview({overview,serviceTypeNames={},showReports=false}:{overview:DashboardServiceOverview;serviceTypeNames?:Record<string,string>;showReports?:boolean}) {
  const ongoing = overview.state === "ongoing";
  const reportsAction=showReports ? <Button asChild variant="outline" size="sm" className="min-h-11 rounded-full border-[#5D94E8]/20 bg-[#EEF3FB] text-[#365FA6] hover:bg-[#5D94E8]/15"><a href="#ai-decision-support"><FileText className="h-4 w-4" aria-hidden="true" />View Reports</a></Button> : null;
  return <section aria-label="Branch and current services" className="min-w-0 space-y-3">
    <BranchIdentity name={overview.branchName} location={overview.branchLocation} />
    <div className="space-y-3">
      {overview.services.length > 0 ? <>
        {!ongoing && <p className="text-sm text-slate-600">No ongoing service.</p>}
        <AnimatedDisclosure actions={reportsAction} trigger={
            <StatusBadge variant={ongoing ? "success" : "info"} className="px-3 py-1.5 text-sm font-semibold sm:text-base">
              {ongoing ? <Radio className="mr-2 h-4 w-4" aria-hidden="true" /> : <CalendarDays className="mr-2 h-4 w-4" aria-hidden="true" />}
              {ongoing ? `${overview.services.length} Ongoing ${overview.services.length === 1 ? "Service" : "Services"}` : `${overview.scheduledTotal} Scheduled ${overview.scheduledTotal === 1 ? "Service" : "Services"}`}
              <ChevronDown className="ml-2 h-4 w-4 transition-transform group-data-[state=open]/services:rotate-180" aria-hidden="true" />
            </StatusBadge>
          }>
          {!ongoing && <p className="text-sm text-slate-600">{overview.scheduledTotal > overview.services.length ? `Next ${overview.services.length} scheduled services:` : "Coming up next:"}</p>}
          <ul aria-label={ongoing ? "Ongoing services" : "Upcoming scheduled services"} className="grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
          {overview.services.map(service => {
            const href = ongoing && overview.canViewServiceDetails ? `/portal/services/${service.id}` : null;
            const startsAt = new Date(serviceStartInstant(service.date, service.startTime)).toISOString();
            const content = <>
              <div className="flex items-start justify-between gap-2">
                <h3 className="min-w-0 break-words text-sm font-semibold text-[#203264]">{service.name}</h3>
                {href && <ArrowUpRight className="size-4 shrink-0 text-[#365FA6]" aria-hidden="true" />}
              </div>
              <StatusBadge variant="info" className="self-start">{formatServiceType(service.serviceType || "service", serviceTypeNames)}</StatusBadge>
              <div className="mt-auto space-y-1 text-xs text-slate-600">
                {overview.showServiceBranches && <p className="flex items-start gap-1.5"><MapPin className="size-3.5 shrink-0 text-[#365FA6]" aria-hidden="true" />{service.branchName}</p>}
                <p className="flex items-start gap-1.5"><Clock3 className="size-3.5 shrink-0 text-[#365FA6]" aria-hidden="true" /><time dateTime={startsAt}>{ongoing ? "Started " : ""}{formatManilaTimestamp(startsAt)}</time></p>
              </div>
            </>;
            return <li key={service.id} className="min-w-0">
              {href ? <Link preserveContext href={href} className={`${serviceCardClass} transition hover:border-[#5D94E8]/60 hover:bg-[#F8FAFD] hover:shadow-md focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-[#365FA6]`}>{content}</Link>
                : <div className={serviceCardClass}>{content}</div>}
            </li>;
          })}
          </ul>
        </AnimatedDisclosure>
      </> : <div className="flex flex-wrap items-center gap-3"><p className="text-sm text-slate-600" role={overview.state === "unavailable" ? "status" : undefined}>{overview.state === "unavailable" ? "Service status is currently unavailable. Refresh to try again." : overview.state === "no-access" ? "No accessible branch is available for service status." : "No ongoing or scheduled services."}</p>{reportsAction}</div>}
    </div>
  </section>;
}
