"use client";

import { useLayoutEffect, useRef, useState } from "react";
import { AnimatedNumber } from "@/components/ui/animated-number";
import { cn } from "@/lib/utils";
import { reportMoneyVariants } from "./presentation";

export default function ReportMoneyMetric({ value, className, as: Tag = "p" }: {
  value: string;
  className?: string;
  as?: "p" | "dd";
}) {
  const container = useRef<HTMLElement | null>(null);
  const samples = useRef<HTMLSpanElement>(null);
  const [fit, setFit] = useState<{ value: string; display: string; scale: number } | null>(null);
  const variants = reportMoneyVariants(value);

  useLayoutEffect(() => {
    const element = container.current;
    const measurements = samples.current;
    if (!element || !measurements) return;
    const update = () => {
      const candidates = Array.from(measurements.children);
      const width = element.getBoundingClientRect().width;
      const best = candidates.find(candidate => candidate.getBoundingClientRect().width <= width) ?? candidates.at(-1);
      const display = best?.textContent ?? value;
      const sampleWidth = best?.getBoundingClientRect().width ?? 0;
      const scale = width > 0 && sampleWidth > width ? width / sampleWidth : 1;
      setFit(current => current?.value === value && current.display === display && current.scale === scale ? current : { value, display, scale });
    };
    update();
    if (typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(update);
    observer.observe(element);
    for (const sample of measurements.children) observer.observe(sample);
    return () => observer.disconnect();
  }, [value]);

  const current = fit?.value === value ? fit : null;
  return <Tag ref={element => { container.current = element; }} className={cn("relative min-w-0", className)} title={value}>
    <span className="sr-only">{value}</span>
    <span aria-hidden="true" className="block overflow-hidden whitespace-nowrap" style={current && current.scale < 1 ? { fontSize: `${current.scale}em` } : undefined}>
      <AnimatedNumber value={current?.display ?? value} />
    </span>
    <span ref={samples} aria-hidden="true" className="pointer-events-none invisible absolute inset-x-0 top-0 h-0 overflow-hidden whitespace-nowrap">
      {variants.map(candidate => <span key={candidate} className="block w-max">{candidate}</span>)}
    </span>
  </Tag>;
}
