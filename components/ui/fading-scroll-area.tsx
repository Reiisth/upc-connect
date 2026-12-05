"use client";

import { useLayoutEffect, useRef, useState, type ReactNode } from "react";

export function FadingScrollArea({ label, children }: { label: string; children: ReactNode }) {
  const viewportRef = useRef<HTMLDivElement>(null);
  const [edges, setEdges] = useState({ above: false, below: false });

  useLayoutEffect(() => {
    const viewport = viewportRef.current;
    if (!viewport) return;
    function update() {
      if (!viewport) return;
      const above = viewport.scrollTop > 1;
      const below = viewport.scrollHeight - viewport.clientHeight - viewport.scrollTop > 1;
      setEdges(previous => previous.above === above && previous.below === below ? previous : { above, below });
    }
    update();
    viewport.addEventListener("scroll", update, { passive: true });
    const resize = typeof ResizeObserver !== "undefined" ? new ResizeObserver(update) : null;
    resize?.observe(viewport);
    if (viewport.firstElementChild) resize?.observe(viewport.firstElementChild);
    return () => {
      viewport.removeEventListener("scroll", update);
      resize?.disconnect();
    };
  }, []);

  return <div className="relative -mx-4 flex min-h-0 flex-col sm:-mx-5 lg:flex-1">
    <div ref={viewportRef} tabIndex={0} role="region" aria-label={label}
      className="max-h-96 min-h-0 overflow-y-auto overscroll-contain [scrollbar-width:none] focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-primary lg:max-h-none lg:flex-1 [&::-webkit-scrollbar]:hidden"
      style={edges.below ? { maskImage: "linear-gradient(to bottom, black calc(100% - 2.75rem), transparent)" } : undefined}>
      {children}
    </div>
    {edges.above && <span aria-hidden="true" className="pointer-events-none absolute inset-x-0 top-0 h-3 bg-gradient-to-b from-slate-300/45 to-transparent" />}
  </div>;
}
