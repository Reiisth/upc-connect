import Loading from "./loading";
import Link from "next/link";
import { Suspense } from "react";
import { ExternalLink, Eye, Pencil, Plus, ShieldCheck } from "lucide-react";

import { hasAnyPermission, hasPermission } from "@/lib/permissions";

import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { PageContainer } from "@/components/ui/page-container";
import { PageHeader } from "@/components/ui/page-header";
import { StatusBadge } from "@/components/ui/status-badge";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { TableActionButton } from "@/components/ui/table-action-button";

import { requireAdministrationPermission } from "../access";
import { canViewRoleAssignments } from "./assignments";
import { getRolesOverview } from "./data";
import { RoleLifecycleActions } from "./RoleLifecycleActions";

export default function RolesPage() {
  return (
    <Suspense fallback={<Loading />}>
      <RolesContent />
    </Suspense>
  );
}

async function RolesContent() {
  const access = await requireAdministrationPermission("roles.view");
  const roles = await getRolesOverview();
  const canCreate = hasPermission(access.permissions, "roles.create");
  const canEdit = hasAnyPermission(access.permissions, [
    "roles.update",
    "roles.manage_permissions",
  ]);
  const canDeactivate = hasPermission(
    access.permissions,
    "roles.deactivate",
  );
  const canDelete = hasPermission(access.permissions, "roles.delete");

  return (
    <PageContainer>
      <PageHeader
        backHref="/portal/administration"
        backLabel="Back to Administration"
        inTopBar
        title="Roles & Permissions"
      />
      {canCreate ? (
          <div className="flex justify-end">
          <Button asChild>
            <Link href="/portal/administration/roles/new">
              <Plus />
              Add Role
            </Link>
          </Button>
          </div>
        ) : null}

      {roles.length === 0 ? (
        <EmptyState
          icon={<ShieldCheck className="h-5 w-5" />}
          title="No roles found"
          description="There are no role metadata records available to display."
        />
      ) : (
        <Table mobileCards mobileLabels={["Role", "Key", "Type", "Status", "Permissions", "Assigned Users", "Actions"]}>
          <TableHeader>
            <TableRow>
              <TableHead>Role</TableHead>
              <TableHead>Key</TableHead>
              <TableHead>Type</TableHead>
              <TableHead>Status</TableHead>
              <TableHead>Permissions</TableHead>
              <TableHead>Assigned Users</TableHead>
              <TableHead data-actions-column aria-label="Row actions" />
            </TableRow>
          </TableHeader>

          <TableBody>
            {roles.map((role) => {
              const name = role.display_name ?? role.name ?? role.key;
              const href = canViewRoleAssignments(access.permissions, role.is_staff)
                ? `/portal/administration/roles/${role.id}/members` : undefined;
              return (
                <TableRow key={role.id} mobile={{ title: name, titleHref: href }}>
                  <TableCell>
                    <div className="min-w-[180px]">
                      {href ? <Link href={href} className="inline-flex items-center gap-1.5 font-medium text-[#203264] hover:underline">
                        {name}<ExternalLink className="size-3.5 shrink-0" aria-hidden="true" />
                      </Link> : <p className="font-medium text-slate-900">{name}</p>}
                      {role.description && (
                        <p className="mt-1 max-w-sm text-xs text-slate-500">
                          {role.description}
                        </p>
                      )}
                    </div>
                  </TableCell>

                  <TableCell>
                    <code className="rounded bg-slate-100 px-2 py-1 text-xs text-slate-700">
                      {role.key}
                    </code>
                  </TableCell>

                  <TableCell>
                    <div className="flex flex-wrap gap-1.5">
                      <StatusBadge variant={role.is_system ? "info" : "default"}>
                        {role.is_system ? "System" : "Custom"}
                      </StatusBadge>
                      <StatusBadge variant={role.is_staff ? "success" : "muted"}>
                        {role.is_staff ? "Staff" : "Non-staff"}
                      </StatusBadge>
                    </div>
                  </TableCell>

                  <TableCell>
                    <StatusBadge variant={role.is_active ? "success" : "muted"}>
                      {role.is_active ? "Active" : "Inactive"}
                    </StatusBadge>
                  </TableCell>

                  <TableCell>{role.assigned_permission_count}</TableCell>
                  <TableCell>{role.assigned_user_count}</TableCell>

                  <TableCell data-label="Actions">
                    <div className="flex flex-wrap items-center gap-3">
                      {canEdit ? (
                        <TableActionButton href={`/portal/administration/roles/${role.id}`} icon={<Pencil />}>
                          Edit
                        </TableActionButton>
                      ) : (
                        <TableActionButton href={`/portal/administration/roles/${role.id}`} icon={<Eye />}>
                          View
                        </TableActionButton>
                      )}

                      <RoleLifecycleActions
                        roleId={role.id}
                        roleKey={role.key}
                        roleName={role.display_name ?? role.name ?? role.key}
                        isSystem={role.is_system}
                        isActive={role.is_active}
                        canDeactivate={canDeactivate}
                        canDelete={canDelete}
                      />
                    </div>
                  </TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
      )}
    </PageContainer>
  );
}
