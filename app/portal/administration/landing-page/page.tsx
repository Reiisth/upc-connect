import { Suspense } from "react";
import { CompactFormSkeleton } from "@/components/ui/compact-form-skeleton";
import { FeedbackMessage } from "@/components/ui/feedback-message";
import { PageContainer } from "@/components/ui/page-container";
import { PageHeader } from "@/components/ui/page-header";
import { readFacebookLivestreamUrl, readLandingPageMessages } from "@/lib/public-site-settings";
import { requireLandingPageAdmin } from "./access";
import { LandingPageMessagesForm } from "./LandingPageMessagesForm";
import { LivestreamForm } from "./LivestreamForm";

export default function LandingPageSettings() {
  return <Suspense fallback={<CompactFormSkeleton label="landing page settings" fields={[2, 3]} />}><Content /></Suspense>;
}

async function Content() {
  await requireLandingPageAdmin();
  const [initialUrl, messages] = await Promise.all([
    readFacebookLivestreamUrl().then(url => url ?? "").catch(() => null),
    readLandingPageMessages().catch(() => null),
  ]);

  return (
    <PageContainer className="max-w-3xl">
      <PageHeader inTopBar title="Landing Page" backHref="/portal/administration" backLabel="Back to Administration" />
      {initialUrl === null
        ? <FeedbackMessage>Landing page settings are unavailable.</FeedbackMessage>
        : <LivestreamForm initialUrl={initialUrl} />}
      {messages
        ? <LandingPageMessagesForm {...messages} />
        : <FeedbackMessage>Landing page content is unavailable.</FeedbackMessage>}
    </PageContainer>
  );
}
