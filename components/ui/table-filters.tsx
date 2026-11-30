"use client";
import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { SlidersHorizontal, X } from "lucide-react";
import { cn } from "@/lib/utils";
import { Button } from "./button";
import { FilterSelectContext } from "./filter-select-context";
import { announceTablePopup, useTablePopup } from "./use-table-popup";
export function TableFilters({ children, activeCount = 0 }: {
    children: ReactNode;
    activeCount?: number;
}) {
    const [open, setOpen] = useState(false);
    const id = useId(), root = useRef<HTMLDivElement>(null), trigger = useRef<HTMLButtonElement>(null), panel = useRef<HTMLDivElement>(null);
    useTablePopup(root, () => setOpen(false));
    useEffect(() => {
        if (!open)
            return;
        panel.current?.focus();
        const outside = (event: PointerEvent) => {
            if (root.current?.contains(event.target as Node)) return;
            // Radix owns the first outside press while its portaled picker is open.
            const openPicker = document.querySelectorAll<HTMLElement>('[data-filter-select-owner][data-state="open"]');
            if (Array.from(openPicker).some(picker => picker.dataset.filterSelectOwner === id)) return;
            setOpen(false);
        };
        const escape = (event: KeyboardEvent) => { if (event.key === 'Escape' && !event.defaultPrevented &&
            (event.target as Element | null)?.closest?.<HTMLElement>('[data-filter-select-owner]')?.dataset.filterSelectOwner !== id) {
            setOpen(false);
            trigger.current?.focus();
        } };
        document.addEventListener('pointerdown', outside, true);
        document.addEventListener('keydown', escape);
        return () => { document.removeEventListener('pointerdown', outside, true); document.removeEventListener('keydown', escape); };
    }, [id, open]);
    return <div ref={root} className="static !w-auto !flex-none sm:relative">
    <Button ref={trigger} type="button" variant="outline" data-active={activeCount > 0 || undefined} title={activeCount ? `${activeCount} ${activeCount === 1 ? "filter" : "filters"} applied` : undefined} aria-label={activeCount ? `Filters, ${activeCount} applied` : undefined} className={cn("relative h-9 min-h-9 gap-1.5 px-2.5 text-xs sm:h-9 sm:min-h-9 sm:gap-2 sm:px-4 sm:text-sm", activeCount > 0 && "border-[#5D94E8] bg-[#EEF3FB] font-semibold text-[#203264]")} aria-expanded={open} aria-haspopup="dialog" aria-controls={id} onClick={() => { if (!open) announceTablePopup(root.current); setOpen(value => !value); }}><SlidersHorizontal aria-hidden="true"/>Filters{activeCount > 0 && <span aria-hidden="true" className="absolute -right-1 -top-1 inline-flex h-4 min-w-4 items-center justify-center rounded-full bg-[#365FA6] px-1 text-[10px] font-bold leading-none tabular-nums text-white">{activeCount}</span>}</Button>
    <div ref={panel} id={id} role="dialog" aria-label="Table filters" tabIndex={-1} aria-hidden={!open} inert={!open} hidden={!open} className="absolute right-0 top-full z-50 mt-2 max-h-[70vh] w-56 max-w-[calc(100vw-2rem)] overflow-x-hidden overflow-y-auto ui-popup-surface p-3 outline-none">
      <div className="mb-2 flex items-center justify-between"><h3 className="text-sm font-semibold text-[#203264]">Filters</h3><Button type="button" variant="ghost" size="icon" className="!size-6 !min-h-0 !min-w-0 !rounded-full !p-0" aria-label="Close filters" onClick={() => { setOpen(false); trigger.current?.focus(); }}><X aria-hidden="true" className="!size-3.5"/></Button></div>
      <FilterSelectContext.Provider value={id}>
        <div className="grid min-w-0 gap-3 [&>*]:min-w-0 [&_select:not(.sr-only)]:w-full [&_fieldset]:min-w-0 [&_input]:max-w-full [&_button]:max-w-full [&_button]:h-9 [&_button]:min-h-9 [&_button]:text-sm [&_input]:h-9 [&_input]:text-sm">{children}</div>
      </FilterSelectContext.Provider>
    </div>
  </div>;
}
