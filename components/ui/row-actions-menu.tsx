"use client";

import { Ellipsis } from "lucide-react";
import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { RowActionsContext } from "./row-actions-context";

const itemSelector = "a[href], button";

function menuItems(menu: HTMLElement | null) {
  return Array.from(menu?.querySelectorAll<HTMLElement>(itemSelector) ?? [])
    .filter(item => !item.matches(":disabled, [aria-disabled=true]") && !item.closest("[hidden]"));
}

export function RowActionsMenu({ children }: { children: ReactNode }) {
  const id = useId();
  const trigger = useRef<HTMLButtonElement>(null);
  const menu = useRef<HTMLDivElement>(null);
  const fromEnd = useRef(false);
  const [mounted, setMounted] = useState(false);
  const [open, setOpen] = useState(false);
  const close = useCallback((restoreFocus = true) => {
    setOpen(false);
    if (restoreFocus) trigger.current?.focus({ preventScroll: true });
  }, []);
  const closeForDialog = useCallback(() => close(), [close]);

  function show(last = false) {
    fromEnd.current = last;
    setMounted(true);
    setOpen(true);
  }

  useLayoutEffect(() => {
    if (!open) return;
    const panel = menu.current;
    const button = trigger.current;
    if (!panel || !button) return;
    function place() {
      if (!panel || !button) return;
      const anchor = button.getBoundingClientRect();
      if (!anchor.width || !anchor.height || anchor.bottom < 0 || anchor.top > window.innerHeight || anchor.right < 0 || anchor.left > window.innerWidth) {
        close(false);
        return;
      }
      const { offsetHeight: height, offsetWidth: width } = panel;
      panel.style.left = `${Math.max(8, Math.min(anchor.right - width, window.innerWidth - width - 8))}px`;
      panel.style.top = `${anchor.bottom + height + 14 <= window.innerHeight ? anchor.bottom + 6 : Math.max(8, anchor.top - height - 6)}px`;
    }
    function setItemSemantics() {
      panel?.querySelectorAll<HTMLElement>(itemSelector).forEach(item => {
        item.setAttribute("role", "menuitem");
        item.tabIndex = -1;
      });
    }
    setItemSemantics();
    place();
    const items = menuItems(panel);
    (fromEnd.current ? items.at(-1) : items[0])?.focus({ preventScroll: true });
    const observer = typeof MutationObserver === "undefined" ? null : new MutationObserver(() => { setItemSemantics(); place(); });
    observer?.observe(panel, { childList: true, subtree: true });
    window.addEventListener("resize", place);
    window.addEventListener("scroll", place, true);
    return () => {
      window.removeEventListener("resize", place);
      window.removeEventListener("scroll", place, true);
      observer?.disconnect();
    };
  }, [close, open]);

  useEffect(() => {
    if (!open) return;
    const outside = (event: Event) => {
      const target = event.target as Node;
      if (!menu.current?.contains(target) && !trigger.current?.contains(target)) close(false);
    };
    document.addEventListener("pointerdown", outside, true);
    document.addEventListener("focusin", outside);
    return () => {
      document.removeEventListener("pointerdown", outside, true);
      document.removeEventListener("focusin", outside);
    };
  }, [close, open]);

  const panel = <div ref={menu} id={id} hidden={!open} role="menu" aria-label="Row actions" tabIndex={-1}
    className="ui-popup-surface ui-row-actions fixed z-[10000] max-h-[calc(100dvh-1rem)] w-52 max-w-[calc(100vw-1rem)] overflow-y-auto p-1 outline-none"
    onClick={event => {
      const action = (event.target as Element).closest(itemSelector);
      if (action && event.currentTarget.contains(action) && !action.matches(":disabled, [aria-disabled=true], [data-keep-menu-open]")) close();
    }}
    onKeyDown={event => {
      if (event.key === "Escape" || event.key === "Tab") {
        if (event.key === "Escape") { event.preventDefault(); event.stopPropagation(); }
        close();
        return;
      }
      const items = menuItems(menu.current);
      if (!items.length) return;
      const index = items.indexOf(document.activeElement as HTMLElement);
      const next = event.key === "ArrowDown" ? (index + 1) % items.length :
        event.key === "ArrowUp" ? (index < 0 ? items.length - 1 : (index + items.length - 1) % items.length) :
        event.key === "Home" ? 0 : event.key === "End" ? items.length - 1 : null;
      if (next !== null) { event.preventDefault(); items[next]?.focus(); }
    }}>
    {children}
  </div>;

  return <RowActionsContext.Provider value={closeForDialog}>
    <button ref={trigger} type="button" aria-label="Row actions" aria-haspopup="menu" aria-expanded={open} aria-controls={id}
      className="ui-row-actions-trigger inline-flex size-8 items-center justify-center rounded-full text-slate-600 focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#365FA6]"
      onClick={() => open ? close() : show()}
      onKeyDown={event => { if (event.key === "ArrowDown" || event.key === "ArrowUp") { event.preventDefault(); show(event.key === "ArrowUp"); } }}>
      <Ellipsis className="size-4" aria-hidden="true" />
    </button>
    {mounted ? createPortal(panel, document.body) : panel}
  </RowActionsContext.Provider>;
}
