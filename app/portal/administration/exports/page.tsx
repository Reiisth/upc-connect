import { Suspense } from "react";
import { requirePermission } from "@/lib/permissions-server";
import { hasPermission } from "@/lib/permissions";
import { EXPORT_KINDS,EXPORT_CATALOG } from "@/lib/data-exports/catalog";
import { PageContainer } from "@/components/ui/page-container";
import { PageHeader } from "@/components/ui/page-header";
import { PageSkeleton } from "@/components/ui/page-skeleton";
import { BranchCard } from "@/components/ui/branch-card";
import DataExports from "./DataExports";
export default function DataExportsPage(){return <Suspense fallback={<PageSkeleton showHeader={false} kind="form" label="data exports"/>}><Content/></Suspense>;}
async function Content(){const access=await requirePermission('administration.export_data');return <PageContainer><BranchCard/><PageHeader title="Data Exports" backHref="/portal/administration" backLabel="Back to Administration"/><DataExports kinds={EXPORT_KINDS.filter(kind=>hasPermission(access.permissions,EXPORT_CATALOG[kind].permission))}/></PageContainer>;}
