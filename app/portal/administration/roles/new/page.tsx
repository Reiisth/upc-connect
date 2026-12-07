import Loading from "./loading";
import { Suspense } from "react";


import { hasPermission } from "@/lib/permissions";

import { PageContainer } from "@/components/ui/page-container";
import { PageHeader } from "@/components/ui/page-header";

import { requireAdministrationPermission } from "../../access";
import RoleCreateForm from "../RoleCreateForm";
import { getActivePermissions } from "../data";

export default function NewRolePage() {
  return (
    <Suspense fallback={<Loading />}>
      <NewRoleContent />
    </Suspense>
  );
}

async function NewRoleContent() {
  const access = await requireAdministrationPermission("roles.create");
  const canManagePermissions = hasPermission(
    access.permissions,
    "roles.manage_permissions",
  );
  const permissions = canManagePermissions
    ? await getActivePermissions()
    : [];

  return (
    <PageContainer>
      <PageHeader
        backHref="/portal/administration/roles"
        backLabel="Back to Roles & Permissions"
        inTopBar
        title="Add Role"
      />

      <RoleCreateForm
        permissions={permissions}
        canManagePermissions={canManagePermissions}
      />

    </PageContainer>
  );
}
