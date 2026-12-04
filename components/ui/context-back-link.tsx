"use client";

import { useLayoutEffect, useState, type ComponentProps } from "react";
import { usePathname } from "next/navigation";
import { portalReturnHref } from "@/lib/list-context-navigation";
import { portalRouteHeading } from "@/lib/portal-branch";
import Link from "./intent-link";

export function ContextBackLink({ href, label, showLabel, children, ...props }: Omit<ComponentProps<typeof Link>, "href"> & {
  href: string;
  label: string;
  showLabel?: boolean;
}) {
  const pathname = usePathname();
  const [source, setSource] = useState<{ path: string; href?: string }>();
  useLayoutEffect(() => {
    const current = new URL(window.location.href);
    setSource({
      path: current.pathname,
      href: portalReturnHref(current.searchParams.get("returnTo"), current.pathname),
    });
  }, [pathname, href]);
  const backHref = source?.path === pathname ? source.href ?? href : href;
  const backPath = backHref.split("?")[0];
  const backLabel = backPath === href.split("?")[0] ? label : `Back to ${portalRouteHeading(backPath).title}`;
  return <Link {...props} href={backHref} aria-label={backLabel} title={backLabel}>{children}{showLabel && backLabel}</Link>;
}
