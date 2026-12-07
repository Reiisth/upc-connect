import { cacheLife, cacheTag } from "next/cache";
import Loading from "./loading";
import { isProfileDefinition, orderPersonalAnniversary } from "@/lib/member-field-policy";
import { Suspense } from "react";


import { createAdminClient } from "@/lib/supabase/admin";
import { requireAdministrationPermission } from "@/app/portal/administration/access";
import { PageContainer } from "@/components/ui/page-container";
import { PageHeader } from "@/components/ui/page-header";
import FieldManagementTable from "./FieldManagementTable";

export default function FieldManagementPage() {
  return (
    <Suspense fallback={<Loading />}>
      <FieldManagementContent />
    </Suspense>
  );
}

async function FieldManagementContent() {
  "use cache: private";
  cacheLife({ stale: 300 });
  cacheTag("portal:administration-profile-fields");
  await requireAdministrationPermission("administration.view");

  const admin = createAdminClient();

  const { data: fields, error } = await admin
    .from("member_field_definitions")
    .select(`
    id,
    field_key,
    label,
    field_type,
    field_group,
    is_builtin,
    is_required,
    is_visible,
    placeholder,
    options_source,
    options,
    sort_order
  `)
    .order("sort_order", { ascending: true });

  if (error) {
    throw new Error(error.message);
  }

  return (
    <PageContainer>
      <PageHeader backHref="/portal/administration" backLabel="Back to Administration"
        inTopBar
        title="Profile Fields" />
      <FieldManagementTable fields={orderPersonalAnniversary((fields ?? []).filter(isProfileDefinition))} />
    </PageContainer>
  );
}
