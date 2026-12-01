"use client";

import { useLayoutEffect, useRef, useState, type ReactNode } from "react";

export function ScrollableTabs({ children, label, active }: { children: ReactNode; label?: string; active?: string }) {
  const viewport = useRef<HTMLDivElement>(null);
  const [edges, setEdges] = useState({ left: false, right: false });

  useLayoutEffect(() => {
    const element = viewport.current;
    if (!element) return;
    function update() {
      if (!element) return;
      const left = element.scrollLeft > 1;
      const right = element.scrollLeft < element.scrollWidth - element.clientWidth - 1;
      setEdges(current => current.left === left && current.right === right ? current : { left, right });
    }
    update();
    element.addEventListener("scroll", update, { passive: true });
    const observer = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(update);
    observer?.observe(element);
    if (element.firstElementChild) observer?.observe(element.firstElementChild);
    return () => { element.removeEventListener("scroll", update); observer?.disconnect(); };
  }, []);

  useLayoutEffect(() => {
    const element = viewport.current;
    const selected = element?.querySelector('[aria-current="page"], [aria-selected="true"]');
    if (!element || !selected) return;
    const container = element.getBoundingClientRect();
    const tab = selected.getBoundingClientRect();
    if (tab.left < container.left) element.scrollLeft += tab.left - container.left - 8;
    else if (tab.right > container.right) element.scrollLeft += tab.right - container.right + 8;
  }, [active]);

  const content = <div className="ui-scrollable-tabs relative min-w-0 max-w-full" data-hidden-left={edges.left || undefined} data-hidden-right={edges.right || undefined}>
    <div ref={viewport} className="max-w-full overflow-x-auto [scrollbar-width:thin]">{children}</div>
  </div>;
  return label ? <nav aria-label={label} className="min-w-0">{content}</nav> : content;
}
