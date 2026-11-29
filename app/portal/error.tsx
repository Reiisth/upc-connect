"use client";

import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { PageContainer } from "@/components/ui/page-container";

/** Keep navigation available when a page read fails; never expose raw errors. */
export default function PortalError({ reset }: { reset: () => void }) {
  return <PageContainer><div role="alert"><EmptyState
    title="This page is temporarily unavailable"
    description="We could not load this information. Try again, or use the navigation to open another page."
    action={<Button onClick={reset}>Try again</Button>}
  /></div></PageContainer>;
}
