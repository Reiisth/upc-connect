"use client";

import { useEffect, useId, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";

export function Tooltip({ label, content, children }: { label: string; content: ReactNode; children: ReactNode }) {
  const id = useId();
  const trigger = useRef<HTMLButtonElement>(null);
  const popup = useRef<HTMLDivElement>(null);
  const dismissTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [open, setOpen] = useState(false);

  function cancelDismiss() {
    if (dismissTimer.current !== null) clearTimeout(dismissTimer.current);
  }

  function show() {
    cancelDismiss();
    setOpen(true);
  }

  function dismissAfterHover() {
    cancelDismiss();
    dismissTimer.current = setTimeout(() => {
      if (document.activeElement !== trigger.current) setOpen(false);
    }, 120);
  }

  useEffect(() => () => {
    if (dismissTimer.current !== null) clearTimeout(dismissTimer.current);
  }, []);

  useLayoutEffect(() => {
    if (!open || !trigger.current || !popup.current) return;
    const anchor = trigger.current;
    const surface = popup.current;
    function position() {
      const rect = anchor.getBoundingClientRect();
      const { offsetWidth: width, offsetHeight: height } = surface;
      if (rect.bottom < 0 || rect.top > window.innerHeight || rect.right < 0 || rect.left > window.innerWidth) {
        setOpen(false);
        return;
      }
      const left = Math.max(8, Math.min(rect.left + (rect.width - width) / 2, window.innerWidth - width - 8));
      const top = rect.top - height >= 14 ? rect.top - height - 6 : rect.bottom + 6;
      surface.style.left = `${left}px`;
      surface.style.top = `${top}px`;
    }
    function escape(event: KeyboardEvent) {
      if (event.key === "Escape") setOpen(false);
    }
    position();
    window.addEventListener("resize", position);
    window.addEventListener("scroll", position, true);
    document.addEventListener("keydown", escape);
    return () => {
      window.removeEventListener("resize", position);
      window.removeEventListener("scroll", position, true);
      document.removeEventListener("keydown", escape);
    };
  }, [open, content]);

  return <>
    <button ref={trigger} type="button" aria-label={label} aria-describedby={open ? id : undefined}
      className="inline-flex cursor-help items-center rounded-full focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
      onFocus={show} onBlur={() => { cancelDismiss(); setOpen(false); }}
      onPointerEnter={event => { if (event.pointerType !== "touch") show(); }}
      onPointerLeave={dismissAfterHover} onClick={show}>
      {children}
    </button>
    {open && createPortal(
      <div ref={popup} id={id} role="tooltip" onPointerEnter={cancelDismiss} onPointerLeave={dismissAfterHover}
        className="ui-popup-surface fixed z-[10001] max-w-[min(16rem,calc(100vw-1rem))] break-words rounded-xl px-2.5 py-1.5 text-xs font-medium text-[#203264]">
        {content}
      </div>,
      document.body,
    )}
  </>;
}
