"use client";

import type { ReactNode } from "react";
import { usePathname } from "next/navigation";
import { BranchCard } from "@/components/ui/branch-card";
import { PageContainer } from "@/components/ui/page-container";
import { WorkspaceTabs } from "@/components/ui/workspace-tabs";
import { hasAnyPermission, hasPermission, type PermissionKey } from "@/lib/permissions";

const tabs = [
  { key: "members", label: "Member Accounts", href: "/portal/accounts/members" },
  { key: "staff", label: "Staff Accounts", href: "/portal/accounts/staff" },
] as const;

export default function AccountsTabs({ permissions, children }: {
  permissions: readonly PermissionKey[];
  children: ReactNode;
}) {
  const pathname = usePathname();
  const active = tabs.find(tab => tab.href === pathname);
  if (!active) return children;

  const visibleTabs = tabs.filter(tab => tab.key === "members"
    ? hasPermission(permissions, "accounts.view")
    : hasAnyPermission(permissions, ["accounts.view", "accounts.manage_branch_access"]));
  if (!visibleTabs.some(tab => tab.key === active.key)) return children;

  return (
    <PageContainer className="space-y-4 sm:space-y-4">
      <BranchCard />
      <WorkspaceTabs label="Account sections" active={active.key} tabs={visibleTabs} />
      <div>{children}</div>
    </PageContainer>
  );
}
