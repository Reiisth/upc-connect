"use client";

import { ArrowDown, ArrowUp, ChevronsUpDown, RotateCcw } from "lucide-react";
import { cn } from "@/lib/utils";
import type { TableSort } from "@/lib/table-values";
import { useRef } from "react";
import { announceTablePopup, useTablePopup } from "./use-table-popup";

export function TableSortMenu({ sort, onChange, columns, label = "Sort members", showOnDesktop = false }: { sort: TableSort | null; onChange: (sort: TableSort | null) => void; columns: string[]; label?: string; showOnDesktop?: boolean }) {
  const root = useRef<HTMLDetailsElement>(null);
  useTablePopup(root, () => root.current?.removeAttribute("open"));
  function apply(next: TableSort | null, trigger: HTMLButtonElement) {
    onChange(next);
    const details = trigger.closest("details");
    details?.removeAttribute("open");
    details?.querySelector("summary")?.focus();
  }
  const CurrentIcon = sort ? sort.direction === "asc" ? ArrowUp : ArrowDown : ChevronsUpDown;
  const description = sort ? `Sorted by ${columns[sort.column]}, ${sort.direction === "asc" ? "ascending" : "descending"}` : label;
  return <details ref={root} className={cn("group/sort relative shrink-0", !showOnDesktop && "sm:hidden")}>
    <summary onClick={() => { if (!root.current?.open) announceTablePopup(root.current); }} data-active={Boolean(sort) || undefined} aria-label={description} title={description} className={cn("relative flex h-9 cursor-pointer list-none items-center gap-1.5 rounded-2xl border border-slate-300 bg-white px-2.5 text-xs font-medium text-slate-700 shadow-sm sm:gap-2 sm:px-4 sm:text-sm focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#5D94E8] [&::-webkit-details-marker]:hidden", sort && "border-[#5D94E8] bg-[#EEF3FB] font-semibold text-[#203264]")}><CurrentIcon className="size-3.5 sm:size-4" aria-hidden="true" />Sort{sort && <span aria-hidden="true" className="absolute -right-1 -top-1 inline-flex h-4 w-4 items-center justify-center rounded-full bg-[#365FA6] text-[10px] font-bold leading-none text-white">1</span>}</summary>
    <div className="absolute right-0 top-full z-50 mt-2 w-56 ui-popup-surface p-1.5" role="group" aria-label={label}>
      {columns.map((label, column) => {
        const selected = sort?.column === column;
        const Icon = selected ? sort.direction === "asc" ? ArrowUp : ArrowDown : ChevronsUpDown;
        return <button key={label} type="button" aria-pressed={selected} aria-label={`Sort by ${label}${selected ? `, ${sort.direction === "asc" ? "ascending" : "descending"}` : ""}`} className={`flex min-h-9 w-full items-center justify-between gap-3 rounded-xl px-3 py-2 text-left text-sm text-slate-700 hover:bg-slate-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#5D94E8] ${selected ? "font-bold" : ""}`} onClick={event => apply(selected && sort.direction === "desc" ? null : { column, direction: selected ? "desc" : "asc" }, event.currentTarget)}>{label}<Icon className="h-3.5 w-3.5" aria-hidden="true" /></button>;
      })}
      <button type="button" onClick={event => apply(null,event.currentTarget)} className="mt-1 flex min-h-9 w-full items-center gap-2 rounded-xl border-t border-slate-100 px-3 py-2 text-left text-sm text-slate-500 hover:bg-slate-50"><RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />Default order</button>
    </div>
  </details>;
}
