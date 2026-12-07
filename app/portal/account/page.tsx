import { cacheLife, cacheTag } from "next/cache";
import Loading from "./loading";
import { LockKeyhole, Mail } from "lucide-react";
import { BranchCard } from "@/components/ui/branch-card";
import { compactFormSection } from "@/components/ui/compact-form-styles";
import { Suspense } from "react";

import { requireActiveAccount } from "@/lib/auth";
import { PageContainer } from "@/components/ui/page-container";
import { PageHeader } from "@/components/ui/page-header";
import { FormSection } from "@/components/ui/form-section";
import ChangePasswordForm from "./ChangePasswordForm";

export default function AccountPage() {
  return (
    <Suspense fallback={<Loading />}>
      <AccountContent />
    </Suspense>
  );
}

async function AccountContent() {
  "use cache: private";
  cacheLife({ stale: 120 });
  cacheTag("portal:account");
  const { user } = await requireActiveAccount();

  return (
    <PageContainer className="max-w-3xl">
      <PageHeader variant="overview"
        title="My Account"  />
      <BranchCard context={
        <div className="flex min-w-0 items-center gap-3 sm:gap-4">
          <Mail className="size-7 shrink-0 text-[#365FA6] sm:size-8" aria-hidden="true" />
          <h2 className="min-w-0 break-words font-body text-lg font-semibold text-[#203264] sm:text-xl">
            {user.email ?? "No email available"}
          </h2>
        </div>
      } />
      <FormSection title="Change Password" icon={<LockKeyhole />} className={compactFormSection}>
        <ChangePasswordForm />
      </FormSection>
    </PageContainer>
  );
}
