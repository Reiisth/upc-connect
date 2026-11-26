"use client";

import { useEffect, type RefObject } from "react";

const popupEvent = "portal:table-popup-open";

export function announceTablePopup(root: HTMLElement | null) {
  document.dispatchEvent(new window.CustomEvent(popupEvent, { detail: root }));
}

/** Filter and sort disclosures share one open popup across the page. */
export function useTablePopup(root: RefObject<HTMLElement | null>, dismiss: () => void) {
  useEffect(() => {
    const closeOther = (event: Event) => {
      if ((event as CustomEvent<HTMLElement>).detail !== root.current) dismiss();
    };
    document.addEventListener(popupEvent, closeOther);
    return () => document.removeEventListener(popupEvent, closeOther);
  }, [root, dismiss]);
}
