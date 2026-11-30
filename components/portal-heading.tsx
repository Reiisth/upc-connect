"use client";

import { createContext, useContext, useLayoutEffect } from "react";
import { usePathname } from "next/navigation";

export type PortalHeading = {
  pathname: string;
  title: string;
  backHref?: string;
  backLabel: string;
};

type RegisterHeading = (heading: PortalHeading) => () => void;
export const PortalHeadingContext = createContext<RegisterHeading | null>(null);
export const PortalNavigationContext = createContext<((pathname: string) => () => void) | null>(null);

export function PortalHeadingRegistration({ title, backHref, backLabel }: Omit<PortalHeading, "pathname">) {
  const register = useContext(PortalHeadingContext);
  const pathname = usePathname();
  useLayoutEffect(() => register?.({ pathname, title, backHref, backLabel }), [register, pathname, title, backHref, backLabel]);
  return null;
}
