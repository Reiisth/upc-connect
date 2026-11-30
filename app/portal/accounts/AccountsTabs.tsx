"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { ShieldCheck, Users } from "lucide-react";
import { hasPermission } from "@/lib/permissions";
import type { PermissionKey } from "@/lib/permissions";

const tabs = [
  {
    label: "Member Accounts",
    href: "/portal/accounts/members",
    icon: Users,
  },
  {
    label: "Staff Accounts",
    href: "/portal/accounts/staff",
    icon: ShieldCheck,
  },
];

export default function AccountsTabs({ permissions }: { permissions: readonly PermissionKey[] }) {
  const pathname = usePathname();
  const visibleTabs = tabs.filter((tab) => tab.href !== "/portal/accounts/members" || hasPermission(permissions, "accounts.view"));

  return (
    <nav aria-label="Account sections" className="ui-tab-list inline-flex flex-wrap">
      {visibleTabs.map((tab) => {
        const Icon = tab.icon;

        const active =
          pathname === tab.href ||
          pathname.startsWith(`${tab.href}/`);

        return (
          <Link
            key={tab.href}
            href={tab.href}
            aria-current={active ? "page" : undefined}
            className="ui-tab-trigger"
          >
            <Icon className="h-4 w-4" />
            {tab.label}
          </Link>
        );
      })}
    </nav>
  );
}
