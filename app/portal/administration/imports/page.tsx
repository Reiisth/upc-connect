import { Suspense } from "react";
import { requirePermission } from "@/lib/permissions-server";
import { getPortalBranchId } from "@/lib/portal-branch-server";
import { canImportKind } from "@/lib/historical-imports/access";
import { IMPORT_KINDS } from "@/lib/historical-imports/catalog";
import { createAdminClient } from "@/lib/supabase/admin";
import { BranchCard } from "@/components/ui/branch-card";
import { PageContainer } from "@/components/ui/page-container";
import { PageHeader } from "@/components/ui/page-header";
import Loading from "./loading";
import HistoricalImports from "./HistoricalImports";

export default function HistoricalImportsPage() {
  return <Suspense fallback={<Loading />}><Content /></Suspense>;
}

async function Content() {
  const access = await requirePermission("administration.import_data");
  const branchId = await getPortalBranchId();
  const { data: history, error } = branchId ? await createAdminClient().from("historical_import_batches")
    .select("id,kind,source,file_name,status,row_count,imported_count,skipped_count,created_at,imported_at")
    .eq("actor_id", access.user.id).eq("branch_id", branchId).order("created_at", { ascending: false }).limit(10) : { data: [], error: null };
  return <PageContainer>
    <PageHeader inTopBar backHref="/portal/administration" backLabel="Back to Administration" title="Historical Imports" />
    <BranchCard />
    <HistoricalImports key={branchId ?? "all"} kinds={IMPORT_KINDS.filter(kind => canImportKind(access.permissions, kind))} branchSelected={Boolean(branchId)} history={history ?? []} storageReady={!error} />
  </PageContainer>;
}
