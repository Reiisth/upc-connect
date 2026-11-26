import type { ReactNode } from "react";
import { Card } from "./card";
import { cn } from "@/lib/utils";

export function ListMetricCard({ label, value, icon, featured = false, children, figureClassName, className }: { label: string; value: ReactNode; icon?: ReactNode; featured?: boolean; children?: ReactNode; figureClassName?: string; className?: string }) {
  return <Card className={cn("min-w-0 rounded-2xl border-[#5D94E8]/20 p-3.5 shadow-sm sm:p-6", featured ? "bg-gradient-to-br from-[#EDF4FF] via-white to-white" : "bg-white", className)}>
    <div className="flex items-start justify-between gap-3"><p className="min-h-8 text-xs font-medium leading-snug text-slate-500 sm:min-h-5 sm:text-sm">{label}</p>{icon && <span aria-hidden="true" className="shrink-0 text-[#365FA6] [&_svg]:h-4 [&_svg]:w-4 sm:[&_svg]:h-5 sm:[&_svg]:w-5">{icon}</span>}</div>
    <p className={cn("mt-2 whitespace-normal [overflow-wrap:anywhere] text-3xl font-semibold leading-tight tracking-tight tabular-nums text-[#203264] sm:mt-3 sm:text-5xl", figureClassName)}>{typeof value === "number" ? value.toLocaleString("en-PH") : value}</p>
    {children}
  </Card>;
}
