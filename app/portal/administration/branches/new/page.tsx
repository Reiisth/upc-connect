import { Building2 } from "lucide-react";
import { compactFormActions, compactFormGrid, compactFormSection } from "@/components/ui/compact-form-styles";
import Loading from "./loading";
import Link from "next/link";
import { Suspense } from "react";


import { createBranch } from "../actions";
import { requireAdministrationPermission } from "../../access";

import { Button } from "@/components/ui/button";
import { FormActions } from "@/components/ui/form-actions";
import { FormField } from "@/components/ui/form-field";
import { FormSection } from "@/components/ui/form-section";
import { Input } from "@/components/ui/input";
import { PageContainer } from "@/components/ui/page-container";
import { PageHeader } from "@/components/ui/page-header";

export default function NewBranchPage() {
  return (
    <Suspense fallback={<Loading />}>
      <NewBranchContent />
    </Suspense>
  );
}

async function NewBranchContent() {
  await requireAdministrationPermission("branches.manage");

  return (
    <PageContainer className="max-w-3xl">
      <PageHeader
        backHref="/portal/administration/branches"
        backLabel="Back to Church Branches"
        inTopBar
        title="Add Branch"
      />

      <form action={createBranch}>
        <FormSection
          title="Branch Information"
          icon={<Building2 />}
          className={compactFormSection}
        >
          <div className={compactFormGrid}>
            <FormField
              label="Branch Name"
              htmlFor="name"
              required
              className="sm:col-span-2"
            >
              <Input
                id="name"
                name="name"
                type="text"
                required
                placeholder="e.g. UPC Batangas Main"
              />
            </FormField>

            <FormField
              label="Branch Code"
              htmlFor="code"
              required
              description="Use a short unique code such as MAIN or LEMERY."
            >
              <Input
                id="code"
                name="code"
                type="text"
                required
                placeholder="e.g. MAIN"
                className="uppercase"
              />
            </FormField>

            <FormField
              label="Country"
              htmlFor="country"
            >
              <Input
                id="country"
                name="country"
                type="text"
                defaultValue="Philippines"
              />
            </FormField>

            <FormField
              label="Street Address"
              htmlFor="street_address"
              className="sm:col-span-2"
            >
              <Input
                id="street_address"
                name="street_address"
                type="text"
                placeholder="Street / Sitio / Purok"
              />
            </FormField>

            <FormField
              label="Barangay"
              htmlFor="barangay"
            >
              <Input
                id="barangay"
                name="barangay"
                type="text"
              />
            </FormField>

            <FormField
              label="City / Municipality"
              htmlFor="city"
            >
              <Input
                id="city"
                name="city"
                type="text"
              />
            </FormField>

            <FormField
              label="Province"
              htmlFor="province"
            >
              <Input
                id="province"
                name="province"
                type="text"
              />
            </FormField>
          </div>

          <FormActions className={compactFormActions}>
            <Button variant="outline" asChild>
              <Link href="/portal/administration/branches">
                Cancel
              </Link>
            </Button>

            <Button type="submit">
              Create Branch
            </Button>
          </FormActions>
        </FormSection>
      </form>
    </PageContainer>
  );
}
