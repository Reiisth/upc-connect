"use client";

import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { chartTooltipPosition, type ChartTooltipAnchor } from "@/lib/chart-tooltip-position";

export function ChartTooltip({ id, anchor, children, onEnter, onLeave }: {
  id: string; anchor: ChartTooltipAnchor | null; children: ReactNode; onEnter?: () => void; onLeave?: () => void;
}) {
  const element = useRef<HTMLDivElement>(null);
  const [mounted, setMounted] = useState(false);
  const [position, setPosition] = useState({left:8,top:8});
  useEffect(() => {setMounted(true);}, []);
  useLayoutEffect(() => {
    if (!mounted || !anchor || !element.current) return;
    const bounds=element.current.getBoundingClientRect();
    setPosition(chartTooltipPosition(anchor,bounds.width,bounds.height,window.innerWidth,window.innerHeight));
  }, [mounted,anchor,children]);
  if (!mounted || !anchor) return null;
  return createPortal(<div ref={element} id={id} role="tooltip" data-chart-tooltip="true" onPointerEnter={onEnter} onPointerLeave={onLeave}
    style={position} className="pointer-events-none fixed z-[2147483000] max-h-[calc(100dvh-1rem)] w-64 max-w-[calc(100vw-1rem)] overflow-y-auto rounded-xl border border-slate-200 bg-white p-2.5 font-body text-xs text-slate-600 shadow-md">
    {children}
  </div>,document.body);
}
