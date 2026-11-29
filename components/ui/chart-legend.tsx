"use client";

import { Check } from "lucide-react";

export type ChartLegendItem = { key: string; label: string; color: string; visible: boolean };

export function ChartLegend({ label, items, onToggle }: { label: string; items: ChartLegendItem[]; onToggle: (key: string) => void }) {
  return <div role="group" aria-label={label} className="flex flex-wrap items-center gap-x-2 gap-y-1 py-1">
    {items.map(item => <button key={item.key} type="button" aria-pressed={item.visible}
      aria-label={`${item.visible ? "Hide" : "Show"} ${item.label}`} onClick={() => onToggle(item.key)}
      className={`inline-flex min-h-9 items-center gap-2 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#5D94E8] ${item.visible ? "border-slate-200 bg-white text-slate-700 hover:bg-slate-50" : "border-transparent text-slate-400 hover:bg-slate-50"}`}>
      <span aria-hidden="true" className="h-2.5 w-2.5 shrink-0 rounded-sm" style={{backgroundColor:item.color,opacity:item.visible?1:0.35}} />
      <span>{item.label}</span><span aria-hidden="true" className={`flex h-3.5 w-3.5 items-center justify-center rounded border ${item.visible ? "border-[#5D94E8] bg-[#5D94E8] text-white" : "border-slate-300"}`}>{item.visible && <Check className="h-3 w-3" />}</span>
    </button>)}
  </div>;
}
