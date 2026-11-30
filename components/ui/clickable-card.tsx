import * as React from "react";
import Link from "next/link";

import { cn } from "@/lib/utils";

type ClickableCardProps = {
  href: string;
  children: React.ReactNode;
  className?: string;
};

export function ClickableCard({
  href,
  children,
  className,
}: ClickableCardProps) {
  return (
    <Link
      href={href}
      className={cn(
        "block rounded-xl border border-slate-200 bg-white p-4 transition",
        "hover:border-[#5D94E8] hover:bg-slate-50",
        "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#5D94E8] focus-visible:ring-offset-2",
        className,
      )}
    >
      {children}
    </Link>
  );
}
