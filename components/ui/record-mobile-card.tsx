import type { ReactNode } from "react";
import { ChevronDown, ExternalLink } from "lucide-react";
import Link from "./intent-link";
import { MemberAvatar } from "./member-avatar";
import { decimalParts, tableText } from "@/lib/table-values";
import { cn } from "@/lib/utils";

export type RecordMobileSummary = {
  title: string;
  titleHref?: string;
  onTitleClick?: () => void;
  subtitle?: ReactNode;
  meta?: ReactNode;
  metaClassName?: string;
  omitFields?: string[];
  avatarName?: string;
  memberStatus?: string | null;
  href?: string;
  linkLabel?: string;
  external?: boolean;
  actions?: ReactNode;
  details?: ReactNode;
  paddingClassName?: string;
};

export function RecordMobileCard({ summary, fields, actions }: { summary: RecordMobileSummary; fields: { label: string; value: ReactNode }[]; actions?: ReactNode }) {
  const visibleFields = fields.filter(field => !summary.omitFields?.some(label => label.toLowerCase() === field.label.toLowerCase()));
  return <details className="group/record rounded-3xl border border-slate-200 bg-white">
    <summary className={cn("flex min-h-16 cursor-pointer list-none items-center gap-2.5 rounded-3xl p-3 focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#5D94E8] [&::-webkit-details-marker]:hidden", summary.paddingClassName)}>
      {summary.avatarName && <MemberAvatar name={summary.avatarName} status={summary.memberStatus} showStatus={summary.memberStatus === "active" || summary.memberStatus === "inactive"} />}
      <div className="min-w-0 flex-1">
        {summary.onTitleClick ? <button type="button" aria-haspopup="dialog" onClick={summary.onTitleClick} className="inline-flex max-w-full items-center gap-1.5 text-left text-sm font-semibold leading-snug text-[#203264] hover:underline">
          <span className="line-clamp-2 break-words">{summary.title}</span><ExternalLink aria-hidden="true" className="size-3.5 shrink-0" />
        </button> : summary.titleHref ? <Link preserveContext href={summary.titleHref} title={summary.title} className="inline-flex max-w-full items-center gap-1.5 text-sm font-semibold leading-snug text-[#203264] hover:underline">
          <span className="line-clamp-2 break-words">{summary.title}</span><ExternalLink aria-hidden="true" className="size-3.5 shrink-0" />
        </Link> : <p title={summary.title} className="line-clamp-2 break-words text-sm font-semibold leading-snug text-[#203264]">{summary.title}</p>}
        {summary.subtitle && <div className="mt-1 break-words text-xs leading-relaxed text-slate-500">{summary.subtitle}</div>}
      </div>
      <div className={`min-w-0 max-w-[45%] shrink-0 space-y-2 text-right ${summary.metaClassName ?? ""}`}><div className="overflow-x-auto text-xs tabular-nums text-slate-600">{summary.meta}</div><ChevronDown aria-hidden="true" className="ml-auto h-3 w-3 text-slate-400 transition-transform group-open/record:rotate-180" /></div>
    </summary>
    <div className={cn("space-y-3 border-t border-slate-100 p-3", summary.paddingClassName)}>
      {summary.href && <div className="flex justify-end">{summary.external ? <a href={summary.href} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-6 items-center gap-1 rounded text-xs font-medium text-[#365FA6] hover:underline">{summary.linkLabel ?? "Open Report"}<ExternalLink aria-hidden="true" className="h-3 w-3" /></a> : <Link preserveContext href={summary.href} className="inline-flex min-h-6 items-center gap-1 rounded text-xs font-medium text-[#365FA6] hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#5D94E8]">{summary.linkLabel ?? "View Details"}<ExternalLink aria-hidden="true" className="h-3 w-3" /></Link>}</div>}
      {visibleFields.length > 0 && <dl className="grid min-w-0 grid-cols-2 gap-3">{visibleFields.map(({ label, value }, index) => {
        const numeric = Boolean(decimalParts(tableText(value)));
        return <div key={`${label}-${index}`} className={`min-w-0 ${numeric ? "col-span-2 text-right" : ""}`}><dt className="mb-1 text-[10px] font-medium text-slate-500">{label}</dt><dd className={`min-w-0 overflow-x-auto text-xs tabular-nums text-slate-700 ${numeric ? "whitespace-nowrap" : ""}`}>{value}</dd></div>;
      })}</dl>}
      {summary.details}
      {(summary.actions || actions) && <div className="mobile-record-actions flex flex-wrap gap-2">{summary.actions}{actions}</div>}
    </div>
  </details>;
}
