"use client";

import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { usePathname } from "next/navigation";
import { Menu, X } from "lucide-react";

type NavigationGroup = { label: string; items: { href: string; link: ReactNode }[] };

export default function MobileNavigation({ groups, profilesShortcut }: { groups: NavigationGroup[]; profilesShortcut?: ReactNode }) {
  const [open, setOpen] = useState(false);
  const pathname = usePathname();
  const id = useId();
  const root = useRef<HTMLDivElement>(null);
  const panel = useRef<HTMLElement>(null);
  const menu = useRef<HTMLButtonElement>(null);

  function close() { setOpen(false); }

  useEffect(() => { setOpen(false); }, [pathname]);

  useEffect(() => {
    if (!open) return;
    const desktop = window.matchMedia("(min-width: 768px)");
    const closeOnDesktop = () => { if (desktop.matches) close(); };
    const outside = (event: PointerEvent) => { if (!root.current?.contains(event.target as Node)) close(); };
    const viewport = window.visualViewport;
    const dock = root.current;
    const syncViewport = () => {
      if (!viewport || !dock) return;
      dock.style.setProperty("--portal-keyboard-inset", `${Math.max(0, window.innerHeight - viewport.height - viewport.offsetTop)}px`);
      dock.style.setProperty("--portal-mobile-viewport", `${viewport.height}px`);
    };
    document.addEventListener("pointerdown", outside, true);
    desktop.addEventListener("change", closeOnDesktop);
    viewport?.addEventListener("resize", syncViewport);
    viewport?.addEventListener("scroll", syncViewport);
    closeOnDesktop();
    syncViewport();
    return () => {
      document.removeEventListener("pointerdown", outside, true);
      desktop.removeEventListener("change", closeOnDesktop);
      viewport?.removeEventListener("resize", syncViewport);
      viewport?.removeEventListener("scroll", syncViewport);
      dock?.style.removeProperty("--portal-keyboard-inset");
      dock?.style.removeProperty("--portal-mobile-viewport");
    };
  }, [open]);

  return <div ref={root} className="portal-mobile-nav fixed inset-x-0 z-50 mx-auto md:hidden"
    onKeyDown={event => {
      if (open && event.key === "Escape") {
        event.preventDefault();
        if (panel.current?.contains(event.target as Node)) menu.current?.focus();
        close();
      }
    }}>
    <div className="flex items-center gap-1 rounded-full border border-slate-200 bg-white/95 p-1 shadow-lg shadow-[#203264]/15 backdrop-blur-md">
      {profilesShortcut && <div onClick={close}>{profilesShortcut}</div>}
      <button ref={menu} type="button" aria-label={open ? "Close navigation menu" : "Open navigation menu"} aria-controls={id} aria-expanded={open}
        className="inline-flex size-11 shrink-0 items-center justify-center rounded-full bg-[#EEF3FB] text-[#203264] hover:bg-[#DCEAFE] focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#365FA6]"
        onClick={() => open ? close() : setOpen(true)}>
        {open ? <X className="size-5" aria-hidden="true" /> : <Menu className="size-5" aria-hidden="true" />}
      </button>
    </div>
    <nav ref={panel} id={id} hidden={!open} aria-label="Portal pages"
      className="ui-popup-surface portal-mobile-nav-results absolute bottom-full left-1/2 mb-2 -translate-x-1/2 space-y-3 overflow-y-auto overscroll-contain p-2.5"
      onKeyDown={event => {
        if (event.key !== "ArrowDown" && event.key !== "ArrowUp") return;
        const links = Array.from(event.currentTarget.querySelectorAll<HTMLAnchorElement>("a[href]"));
        const current = links.indexOf(event.target as HTMLAnchorElement);
        if (current < 0) return;
        event.preventDefault();
        links[(current + (event.key === "ArrowDown" ? 1 : links.length - 1)) % links.length]?.focus();
      }}
      onClick={event => { if ((event.target as Element).closest("a[href]")) { menu.current?.focus(); close(); } }}>
      {groups.map(group => <section key={group.label} aria-label={group.label}>
        <h2 className="px-3 pb-1 text-xs font-semibold uppercase tracking-wide text-slate-500">{group.label}</h2>
        <div className="space-y-0.5">{group.items.map(item => <div key={item.href}>{item.link}</div>)}</div>
      </section>)}
    </nav>
  </div>;
}
