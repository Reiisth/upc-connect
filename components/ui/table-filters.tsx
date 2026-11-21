"use client";
import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { SlidersHorizontal, X } from "lucide-react";
import { Button } from "./button";
export function TableFilters({ children }: {
    children: ReactNode;
}) {
    const [open, setOpen] = useState(false);
    const id = useId(), root = useRef<HTMLDivElement>(null), trigger = useRef<HTMLButtonElement>(null), panel = useRef<HTMLDivElement>(null);
    useEffect(() => {
        if (!open)
            return;
        panel.current?.querySelector<HTMLElement>('button,input,select')?.focus();
        const outside = (event: PointerEvent) => { const target = event.target as Element; if (!root.current?.contains(target) && !target.closest('[data-radix-popper-content-wrapper]'))
            setOpen(false); };
        const escape = (event: KeyboardEvent) => { if (event.key === 'Escape' && !event.defaultPrevented) {
            setOpen(false);
            trigger.current?.focus();
        } };
        document.addEventListener('pointerdown', outside);
        document.addEventListener('keydown', escape);
        return () => { document.removeEventListener('pointerdown', outside); document.removeEventListener('keydown', escape); };
    }, [open]);
    return <div ref={root} className="static !w-auto !flex-none sm:relative">
    <Button ref={trigger} type="button" variant="outline" aria-expanded={open} aria-haspopup="dialog" aria-controls={id} onClick={() => setOpen(value => !value)}><SlidersHorizontal aria-hidden="true"/>Filters</Button>
    <div ref={panel} id={id} role="dialog" aria-label="Table filters" aria-hidden={!open} inert={!open} hidden={!open} className="absolute right-0 top-full z-50 mt-2 max-h-[70vh] w-[min(24rem,calc(100vw-2rem))] overflow-y-auto rounded-2xl border border-slate-200 bg-white p-4 shadow-xl">
      <div className="mb-3 flex items-center justify-between"><h3 className="font-semibold text-[#203264]">Filters</h3><Button type="button" variant="ghost" size="sm" aria-label="Close filters" onClick={() => { setOpen(false); trigger.current?.focus(); }}><X aria-hidden="true"/></Button></div>
      <div className="grid gap-4 [&_select]:w-full [&_fieldset]:min-w-0">{children}</div>
    </div>
  </div>;
}
