"use client";

import { ChevronDown } from "lucide-react";
import type { ReactNode } from "react";
import { Checkbox } from "@/components/ui/checkbox";
import { StatusBadge } from "@/components/ui/status-badge";

import type { PermissionRecord } from "./types";

type RolePermissionsSelectorProps = {
  permissions: PermissionRecord[];
  selectedPermissionIds: string[];
  protectedPermissionIds?: readonly string[];
  disabled?: boolean;
  collapsible?: boolean;
  onToggle: (permissionId: string, checked: boolean) => void;
};

const groupLabels: Record<string, string> = {
  accounts: "Accounts",
  administration: "Administration",
  attendance: "Attendance",
  baptisms: "Baptisms",
  branches: "Branches",
  contributions: "Contributions",
  follow_ups: "Follow-ups",
  departments: "Departments",
  inactivity: "Inactivity",
  members: "Members",
  profile: "Profile",
  reports: "Dashboard",
  roles: "Roles",
  service_types: "Service Types",
  services: "Services",
};

function getGroupKey(permissionKey: string) {
  return permissionKey.split(".")[0] ?? permissionKey;
}

function getGroupLabel(groupKey: string) {
  return groupLabels[groupKey] ?? groupKey;
}

function getPermissionLabel(permission: PermissionRecord) {
  if (permission.key === "reports.view") return "View Dashboard";
  const databaseName = permission.name?.trim();

  if (databaseName && databaseName !== permission.key) {
    return databaseName;
  }

  const segments = permission.key.split(".");
  const action = segments.at(-1) ?? permission.key;

  return action
    .replaceAll("_", " ")
    .replace(/\b\w/g, (letter) => letter.toUpperCase());
}

export function RolePermissionsSelector({
  permissions,
  selectedPermissionIds,
  protectedPermissionIds = [],
  disabled = false,
  collapsible = false,
  onToggle,
}: RolePermissionsSelectorProps) {
  const selectedIds = new Set(selectedPermissionIds);
  const protectedIds = new Set(protectedPermissionIds);
  const groups = new Map<string, PermissionRecord[]>();

  for (const permission of permissions) {
    const groupKey = getGroupKey(permission.key);
    const group = groups.get(groupKey) ?? [];
    group.push(permission);
    groups.set(groupKey, group);
  }

  if (permissions.length === 0) {
    return (
      <div className="rounded-xl border border-dashed border-slate-300 p-4 text-sm text-slate-500">
        No active permissions are available.
      </div>
    );
  }

  return (
    <div className={collapsible ? "space-y-2" : "space-y-6"}>
      {Array.from(groups.entries()).map(([groupKey, groupPermissions]) => (
        <PermissionGroup key={groupKey} name={getGroupLabel(groupKey)} collapsible={collapsible}
          selected={groupPermissions.filter(permission => selectedIds.has(permission.id)).length}
          total={groupPermissions.length}>
          <div className="grid gap-3 md:grid-cols-2">
            {groupPermissions.map((permission) => {
              const selected = selectedIds.has(permission.id);
              const isProtected = protectedIds.has(permission.id);
              const isUnavailable = !permission.is_active && !selected;

              return (
                <label
                  key={permission.id}
                  className={`flex items-start gap-3 rounded-2xl border p-4 transition ${
                    disabled || isUnavailable
                      ? "cursor-not-allowed opacity-70"
                      : "cursor-pointer hover:border-[#5D94E8]"
                  } border-slate-200`}
                >
                  <Checkbox
                    checked={selected}
                    disabled={disabled || isProtected || isUnavailable}
                    onCheckedChange={(checked) =>
                      onToggle(permission.id, checked === true)
                    }
                  />

                  <span className="min-w-0 flex-1">
                    <span className="flex flex-wrap items-center gap-2">
                      <span className="text-sm font-medium text-slate-800">
                        {getPermissionLabel(permission)}
                      </span>

                      {isProtected && (
                        <StatusBadge variant="info">Protected</StatusBadge>
                      )}

                      {!permission.is_active && (
                        <StatusBadge variant="muted">Inactive</StatusBadge>
                      )}
                    </span>

                    {permission.description && (
                      <span className="mt-2 block text-xs leading-5 text-slate-500">
                        {permission.key === "reports.view" ? "View the Dashboard, including membership, attendance, giving, and migration analytics." : permission.description}
                      </span>
                    )}
                  </span>
                </label>
              );
            })}
          </div>
        </PermissionGroup>
      ))}
    </div>
  );
}


function PermissionGroup({ name, selected, total, collapsible, children }: {
  name: string;
  selected: number;
  total: number;
  collapsible: boolean;
  children: ReactNode;
}) {
  if (!collapsible) return (
    <div>
      <div className="mb-3 flex items-center justify-between gap-3">
        <h3 className="font-radio-canada text-sm font-semibold text-[#203264]">{name}</h3>
        <span className="text-xs text-slate-500">{total} {total === 1 ? "permission" : "permissions"}</span>
      </div>
      {children}
    </div>
  );

  return (
    <details className="group rounded-2xl border border-slate-200">
      <summary className="flex min-h-11 cursor-pointer list-none items-center gap-3 rounded-2xl px-3 py-2 text-sm focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary [&::-webkit-details-marker]:hidden">
        <span className="flex-1 font-radio-canada font-semibold text-[#203264]">{name}</span>
        <span className="shrink-0 text-xs tabular-nums text-slate-600">{selected} of {total} assigned</span>
        <ChevronDown className="size-4 shrink-0 text-slate-500 transition-transform group-open:rotate-180 motion-reduce:transition-none" aria-hidden="true" />
      </summary>
      <div className="border-t border-slate-100 p-3">{children}</div>
    </details>
  );
}
