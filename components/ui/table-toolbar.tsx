import * as React from "react";
import { Search } from "lucide-react";
import { Input } from "./input";
import { cn } from "@/lib/utils";

export function TableToolbar({ className, actions, compact = true, children, ...props }: React.HTMLAttributes<HTMLDivElement> & { actions?: React.ReactNode; compact?: boolean }) {
  const controls = <div className={cn("relative flex min-w-0 items-center gap-2 sm:gap-3 [&>select]:w-full lg:[&>select]:w-52", actions && "flex-[1_1_32rem]", compact && !actions && "table-toolbar-compact", className)} {...props}>{children}</div>;
  return actions ? <div className={cn("flex flex-wrap items-end gap-3", compact && "table-toolbar-compact")}>{controls}<div className="ml-auto flex max-w-full flex-wrap items-center justify-end gap-2">{actions}</div></div> : controls;
}

export function SearchInput({ className, ...props }: React.ComponentProps<typeof Input>) {
  const active = Boolean(String(props.value ?? props.defaultValue ?? "").trim());
  return <div data-active={active || undefined} className="relative min-w-0 flex-1 sm:w-72 sm:flex-[0_1_18rem]">
    <Search aria-hidden="true" className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
    <Input type="search" className={cn("pl-9", active && "border-[#5D94E8] bg-[#F4F8FF]", className)} {...props} />
  </div>;
}
