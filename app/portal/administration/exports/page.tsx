import { Suspense } from "react";
import { requirePermission } from "@/lib/permissions-server";
import { hasPermission } from "@/lib/permissions";
import { EXPORT_KINDS,EXPORT_CATALOG } from "@/lib/data-exports/catalog";
import { PageContainer } from "@/components/ui/page-container";
import { PageHeader } from "@/components/ui/page-header";
import Loading from "./loading";
import { BranchCard } from "@/components/ui/branch-card";
import DataExports from "./DataExports";
export default function DataExportsPage(){return <Suspense fallback={<Loading />}><Content/></Suspense>;}
async function Content(){const access=await requirePermission('administration.export_data');return <PageContainer><PageHeader inTopBar title="Data Exports" backHref="/portal/administration" backLabel="Back to Administration"/><BranchCard/><DataExports kinds={EXPORT_KINDS.filter(kind=>hasPermission(access.permissions,EXPORT_CATALOG[kind].permission))}/></PageContainer>;}
