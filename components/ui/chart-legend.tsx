"use client";

import { Button } from "./button";

export type ChartLegendItem = { key: string; label: string; color: string; visible: boolean };

export function ChartLegend({ label, items, onToggle }: { label: string; items: ChartLegendItem[]; onToggle: (key: string) => void }) {
  return <div role="group" aria-label={label} className="flex flex-wrap items-center gap-x-2 gap-y-1 py-1">
    {items.map(item => <Button key={item.key} type="button" variant="ghost" size="sm" aria-pressed={item.visible}
      aria-label={`${item.visible ? "Hide" : "Show"} ${item.label}`} onClick={() => onToggle(item.key)}
      className="gap-2 text-xs">
      <span aria-hidden="true" className="size-2.5 shrink-0 rounded-full" style={{ backgroundColor: item.visible ? item.color : "#94A3B8" }} />
      <span>{item.label}</span>
    </Button>)}
  </div>;
}
