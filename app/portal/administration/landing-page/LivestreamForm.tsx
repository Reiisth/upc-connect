"use client";

import { useActionState, useState } from "react";
import { Video } from "lucide-react";
import { Button } from "@/components/ui/button";
import { compactFormActions, compactFormSection } from "@/components/ui/compact-form-styles";
import { FeedbackMessage } from "@/components/ui/feedback-message";
import { FormActions } from "@/components/ui/form-actions";
import { FormField } from "@/components/ui/form-field";
import { FormSection } from "@/components/ui/form-section";
import { Input } from "@/components/ui/input";
import { saveLivestreamLink } from "./actions";

export function LivestreamForm({ initialUrl }: { initialUrl: string }) {
  const [url, setUrl] = useState(initialUrl);
  const [state, action, pending] = useActionState(saveLivestreamLink, {});

  return (
    <form action={action}>
      <FormSection title="Facebook Livestream" icon={<Video />} className={compactFormSection}>
        <FormField label="Facebook Livestream URL" htmlFor="facebook-livestream" error={state.error}
          description="Paste the Facebook link for the service. Leave this blank to hide the Watch Livestream button.">
          <Input id="facebook-livestream" name="facebookLivestream" type="url" maxLength={2048} disabled={pending}
            value={url} onChange={event => setUrl(event.target.value)} placeholder="https://www.facebook.com/..." />
        </FormField>
        {state.message && <FeedbackMessage variant="success">{state.message}</FeedbackMessage>}
        <FormActions className={compactFormActions}>
          <Button type="submit" pendingLabel="Saving...">Save Changes</Button>
        </FormActions>
      </FormSection>
    </form>
  );
}
