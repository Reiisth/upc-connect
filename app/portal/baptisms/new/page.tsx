import Loading from "./loading";
import { Suspense } from "react";
import { Droplets } from "lucide-react";

import { EmptyState } from "@/components/ui/empty-state";
import { PageContainer } from "@/components/ui/page-container";
import { PageHeader } from "@/components/ui/page-header";

import { createAdminClient } from "@/lib/supabase/admin";

import {
  getAllowedBaptismCreateTypes,
  requireBaptismCreateAccess,
} from "../access";
import { createBaptism } from "../actions";
import { BaptismForm } from "../BaptismForm";
import { formatBaptismType } from "../types";
import { loadBaptismOptions } from "../data";

export default function NewBaptismPage() {
  return (
    <Suspense fallback={<Loading />}>
      <NewBaptismContent />
    </Suspense>
  );
}

async function NewBaptismContent() {
  const access = await requireBaptismCreateAccess();

  const admin = createAdminClient();
  const allowedBaptismTypes = getAllowedBaptismCreateTypes(
    access.permissions,
  );
  const options = await loadBaptismOptions(access, admin, allowedBaptismTypes);

  return (
    <PageContainer className="max-w-3xl">
      <PageHeader
        backHref="/portal/baptisms"
        backLabel="Back to Baptism Records"
        inTopBar
        title={allowedBaptismTypes.length === 1 ? `New ${formatBaptismType(allowedBaptismTypes[0])} Baptism Record` : "New Baptism Record"}
      />

      {options.branches.length === 0 ? (
        <EmptyState
          icon={<Droplets className="h-5 w-5" />}
          title="No active branches available"
          description="You need access to an active church branch before recording a baptism."
        />
      ) : (
        <BaptismForm
          branches={options.branches}
          members={options.members}
          allowedBaptismTypes={allowedBaptismTypes}
          action={createBaptism}
          submitLabel="Save Baptism Record"
        />
      )}
    </PageContainer>
  );
}
