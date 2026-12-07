import { selectPortalBranches } from "@/lib/portal-branch-server";
import { cacheLife, cacheTag } from "next/cache";
import Loading from "./loading";
import { BaptismsSkeleton } from "./BaptismsSkeleton";
import { getBaptismViewTypes } from "@/lib/baptism-view-scope";
import { formatBaptismType } from "./types";
import { baptismSummaryDates } from "./summary-dates";
import Link from "@/components/ui/intent-link";
import { Suspense } from "react";
import { Droplets, Plus } from "lucide-react";

import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { PageContainer } from "@/components/ui/page-container";
import { PageHeader } from "@/components/ui/page-header";

import { createAdminClient } from "@/lib/supabase/admin";
import { getHistoricalRecordBranches } from "@/lib/historical-records";
import {
  hasAnyPermission,
  hasPermission,
} from "@/lib/permissions";

import {
  BAPTISM_CREATE_PERMISSIONS,
  requireBaptismPermission,
} from "./access";
import BaptismsTable from "./BaptismsTable";
import {
  loadBaptismRecords,
} from "./data";

export default function BaptismsPage() {
  return (
    <Suspense fallback={<Loading />}>
      <BaptismsContent />
    </Suspense>
  );
}

async function BaptismsContent() {
  "use cache: private";
  cacheLife({ stale: 60 });
  cacheTag("portal:baptisms");
  const access = await requireBaptismPermission("baptisms.view");
  const admin = createAdminClient();
  const branches = await selectPortalBranches(await getHistoricalRecordBranches(access, admin));
  const allowedTypes = getBaptismViewTypes(access.permissions);
  const [singleType] = allowedTypes.length === 1 ? allowedTypes : [];
  const canCreate = hasAnyPermission(
    access.permissions,
    BAPTISM_CREATE_PERMISSIONS,
  );
  const canUpdateWater = hasPermission(
    access.permissions,
    "baptisms.water.update",
  );
  const canUpdateHolyGhost = hasPermission(
    access.permissions,
    "baptisms.holy_ghost.update",
  );

  return (
    <PageContainer>
      <PageHeader variant="overview"
        title={singleType ? `${formatBaptismType(singleType)} Baptism Records` : "Baptism Records"}

      />

      {branches.length === 0 ? (
        <EmptyState
          icon={<Droplets className="h-5 w-5" />}
          title="No branch access"
          description="There are no church branches available for your account, so baptism records cannot be displayed."
        />
      ) : (
        <Suspense fallback={<BaptismsSkeleton singleType={Boolean(singleType)} canCreate={canCreate} />}>
          <BaptismList
            recordsPromise={loadBaptismRecords(admin, branches, allowedTypes)}
            dashboard={baptismSummaryDates()}
            branches={branches}
            allowedTypes={allowedTypes}
            canUpdateWater={canUpdateWater}
            canUpdateHolyGhost={canUpdateHolyGhost}
            actions={canCreate ? (
              <Button asChild>
                <Link preserveContext href="/portal/baptisms/new">
                  <Plus />
                  {singleType ? `New ${formatBaptismType(singleType)} Baptism Record` : "New Baptism Record"}
                </Link>
              </Button>
            ) : undefined}
          />
        </Suspense>
      )}
    </PageContainer>
  );
}

async function BaptismList({ recordsPromise, ...props }: Omit<React.ComponentProps<typeof BaptismsTable>, "records"> & {
  recordsPromise: ReturnType<typeof loadBaptismRecords>;
}) {
  return <BaptismsTable {...props} records={await recordsPromise} />;
}
