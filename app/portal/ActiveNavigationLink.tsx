"use client";

import Link from "@/components/ui/intent-link";
import { usePathname } from "next/navigation";

/** Small client island for segment-safe current-page state. */
export default function ActiveNavigationLink({
  href,
  className,
  activeClassName,
  inactiveClassName,
  children, label, activePaths,
}: {
  href: string;
  label?: string;
  activePaths?: readonly string[];
  className: string;
  activeClassName: string;
  inactiveClassName: string;
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const activeHref = href.startsWith("/portal/accounts/") ? "/portal/accounts" : href;
  const active = (activePaths ?? [activeHref]).some(path => pathname === path || pathname.startsWith(`${path}/`));

  return (
    <Link
      href={href}
      aria-current={active ? "page" : undefined}
      title={label}
      aria-label={label}
      className={`${className} ${active ? activeClassName : inactiveClassName}`}
    >
      {children}
    </Link>
  );
}

