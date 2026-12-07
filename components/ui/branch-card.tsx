"use client";

import { cn } from "@/lib/utils";
import { useId, type ReactNode } from "react";
import { Building2, CalendarDays, ChevronDown, MapPin } from "lucide-react";
import { usePortalBranch } from "@/components/portal-branch-context";
import { validAnalyticsDate } from "@/lib/analytics/date-range";
import { Card, CardContent, standardCardPadding } from "./card";
import { FilterSelectContext } from "./filter-select-context";

export function BranchIdentity({ name, location }: { name: string; location?: string | null }) {
  return <div className="flex min-w-0 items-center gap-3 sm:gap-4">
    <Building2 className="h-7 w-7 shrink-0 text-[#365FA6] sm:h-8 sm:w-8 lg:h-9 lg:w-9" aria-hidden="true" />
    <div className="min-w-0">
      <h2 className="break-words font-body text-2xl font-semibold leading-tight tracking-tight text-[#203264] sm:text-3xl lg:text-4xl">{name}</h2>
      {location && <p className="mt-1 flex items-start gap-1.5 text-sm leading-relaxed text-slate-600"><MapPin className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" /><span className="break-words">{location}</span></p>}
    </div>
  </div>;
}

export type BranchCardRange = { from?: string; to?: string; label?: string; controls: ReactNode };
const formatDate = (value: string) => new Intl.DateTimeFormat("en-PH", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" }).format(new Date(`${value.slice(0, 10)}T00:00:00Z`));
const validDate = (value?: string) => value && validAnalyticsDate(value.slice(0, 10));

/** Branch selection remains in the top bar. Pages own their filter semantics. */
export function BranchCard({ branches, name, location, context, range, actions, actionsLabel, children }: {
  branches?: readonly { id: string; name: string }[];
  name?: string;
  location?: string | null;
  context?: ReactNode;
  range?: BranchCardRange;
  actions?: ReactNode;
  actionsLabel?: string;
  children?: ReactNode;
}) {
  const portal = usePortalBranch();
  const available = branches ?? portal.branches;
  const selected = portal.branchId ? available.find(branch => branch.id === portal.branchId) : null;
  const branchName = name ?? (portal.branchId ? selected?.name ?? "Selected branch" : available.length === 1 ? available[0].name : available.length ? "All branches" : "No branch access");
  const panelId = useId();
  const from = validDate(range?.from) ? range!.from : undefined;
  const to = validDate(range?.to) ? range!.to : undefined;
  return <Card className="portal-branch-glow border-[#E5EEFC]">
    <CardContent className={cn("grid min-w-0 items-start gap-3", standardCardPadding, range && "lg:grid-cols-[minmax(0,1fr)_auto]")}>
      <div className="min-w-0">{context ?? <BranchIdentity name={branchName} location={location} />}{children && <div className="mt-3">{children}</div>}</div>
      {range && <div className="flex min-w-0 items-center justify-between gap-3 lg:justify-end">
        <p className="min-w-0 text-sm font-medium tabular-nums text-[#203264]">
          {from && to ? <><time dateTime={from}>{formatDate(from)}</time>{from !== to && <> – <time dateTime={to}>{formatDate(to)}</time></>}</> : from ? <>From <time dateTime={from}>{formatDate(from)}</time></> : to ? <>Through <time dateTime={to}>{formatDate(to)}</time></> : "All dates"}
        </p>
        <details className="group/date relative min-w-0 max-w-full shrink-0">
          <summary data-active={Boolean(from || to) || undefined} aria-controls={panelId} className={cn("flex min-h-11 md:min-h-9 cursor-pointer list-none items-center gap-2 rounded-2xl border border-slate-200 bg-white/80 px-3 py-2 text-sm font-medium text-[#203264] transition hover:border-[#5D94E8] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#365FA6] [&::-webkit-details-marker]:hidden", (from || to) && "border-[#5D94E8]/50 bg-[#EEF3FB]")}>
            <CalendarDays className="h-4 w-4 shrink-0 text-[#365FA6]" aria-hidden="true" /><span className="sr-only">Date range: </span><span>{range.label ?? "Date range"}</span><ChevronDown className="h-4 w-4 shrink-0 transition-transform group-open/date:rotate-180" aria-hidden="true" />
          </summary>
          <div id={panelId} className="absolute right-0 top-full z-50 mt-2 max-h-[70dvh] w-80 max-w-[calc(100vw-3rem)] overflow-y-auto ui-popup-surface p-3 [&_form]:grid-cols-1 [&_form]:gap-3 [&_form>div]:col-span-1 [&_form>div]:grid-cols-1 [&_fieldset]:border-0 [&_fieldset]:p-0 [&_fieldset>div]:grid-cols-1 [&_fieldset>div>*]:col-span-1">
            <FilterSelectContext.Provider value={panelId}>{range.controls}</FilterSelectContext.Provider>
          </div>
        </details>
      </div>}
      {actions && <div role={actionsLabel ? "group" : undefined} aria-label={actionsLabel} className="flex flex-wrap items-center justify-end gap-2 border-t border-[#E5EEFC] pt-3 lg:col-span-full">{actions}</div>}
    </CardContent>
  </Card>;
}
