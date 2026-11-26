import { cn } from "@/lib/utils";

export function MemberAvatar({ firstName, lastName, name, status, showStatus = true, className }: {
  firstName?: string;
  lastName?: string;
  name?: string;
  status: string | null | undefined;
  showStatus?: boolean;
  className?: string;
}) {
  const parts = name?.trim().split(/\s+/) ?? [];
  const initials = [firstName ?? parts[0] ?? "", lastName ?? (parts.length > 1 ? parts[parts.length - 1] : "")].map(name => Array.from(name.trim())[0] ?? "").join("").toLocaleUpperCase() || "?";
  const label = status === "active" ? "Active" : status === "inactive" ? "Inactive" : "Unknown";
  return <span role="img" aria-label={showStatus ? `Member status: ${label.toLowerCase()}` : "Member initials"} title={showStatus ? `Member status: ${label.toLowerCase()}` : undefined} className={cn("relative inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#EEF3FB] text-sm font-semibold text-[#365FA6]", className)}>
    <span aria-hidden="true">{initials}</span>
    {showStatus && <span aria-hidden="true" className={cn("absolute bottom-0 right-0 h-3 w-3 rounded-full border-2 border-white", status === "active" ? "bg-emerald-500" : "bg-slate-400")} />}
  </span>;
}
