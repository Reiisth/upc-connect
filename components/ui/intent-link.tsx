"use client";
import Link, { useLinkStatus } from "next/link";
import { PortalNavigationContext } from "@/components/portal-heading";
import { listContextReturnHref } from "@/lib/list-context-navigation";
import { useContext, useEffect, useLayoutEffect, useState, type ComponentProps } from "react";

function LinkPendingHeading({ pathname, report }: { pathname: string; report: (pathname: string) => () => void }) {
  const { pending } = useLinkStatus();
  useLayoutEffect(() => {
    if (pending) return report(pathname);
  }, [pathname, pending, report]);
  return null;
}

function PendingHeading({ pathname }: { pathname: string }) {
  const report = useContext(PortalNavigationContext);
  return report && <LinkPendingHeading pathname={pathname} report={report} />;
}

/** Navigation and table links defer route prefetch until intent, then restore Next defaults. */
export default function IntentLink({children, onMouseEnter, onFocus, onTouchStart, preserveContext = false, restoreContext = false, forwardContext = false, ...props}: ComponentProps<typeof Link> & { preserveContext?: boolean; restoreContext?: boolean; forwardContext?: boolean }) {
  const [intent, setIntent] = useState(false);
  const [source, setSource] = useState("");
  useEffect(() => {
    if (!preserveContext && !restoreContext && !forwardContext) return;
    const sync = () => setSource(window.location.pathname + window.location.search);
    sync();
    window.addEventListener("portal:list-state", sync);
    window.addEventListener("popstate", sync);
    return () => {
      window.removeEventListener("portal:list-state", sync);
      window.removeEventListener("popstate", sync);
    };
  }, [preserveContext, restoreContext, forwardContext]);
  let href = props.href;
  if (restoreContext && source && typeof href === "string") href = listContextReturnHref(href, source.includes("?") ? source.slice(source.indexOf("?")) : "");
  if ((preserveContext || forwardContext) && source && typeof href === "string" && href.startsWith("/portal/")) {
    const url = new URL(href, "http://portal.invalid");
    const original = new URL(source, "http://portal.invalid").searchParams.get("returnTo");
    url.searchParams.set("returnTo", forwardContext && original?.startsWith("/portal/") && !/[\\\r\n]/.test(original) ? original : source);
    href = url.pathname + url.search + url.hash;
  }
  const pathname = typeof href === "string" ? href.split(/[?#]/, 1)[0] : href.pathname;
  function prepareNavigation() {
    setIntent(true);
    if (preserveContext || restoreContext || forwardContext) setSource(window.location.pathname + window.location.search);
  }
  return <Link {...props} href={href} prefetch={intent ? null : false}
    onMouseEnter={event => { prepareNavigation(); onMouseEnter?.(event); }}
    onFocus={event => { prepareNavigation(); onFocus?.(event); }}
    onTouchStart={event => { prepareNavigation(); onTouchStart?.(event); }}>
    {children}
    {pathname && (pathname === "/portal" || pathname.startsWith("/portal/")) && <PendingHeading pathname={pathname} />}
  </Link>;
}

