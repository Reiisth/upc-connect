"use client";

import { useActionState, useState } from "react";
import { Megaphone } from "lucide-react";
import { Button } from "@/components/ui/button";
import { compactFormActions, compactFormSection } from "@/components/ui/compact-form-styles";
import { FeedbackMessage } from "@/components/ui/feedback-message";
import { FormActions } from "@/components/ui/form-actions";
import { FormField } from "@/components/ui/form-field";
import { FormSection } from "@/components/ui/form-section";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { saveLandingPageMessages } from "./actions";

export function LandingPageMessagesForm({ announcement, announcementSubject, dailyMessage, dailyReference }: {
  announcement: string;
  announcementSubject: string;
  dailyMessage: string;
  dailyReference: string;
}) {
  const [subject, setSubject] = useState(announcementSubject);
  const [notice, setNotice] = useState(announcement);
  const [message, setMessage] = useState(dailyMessage);
  const [reference, setReference] = useState(dailyReference);
  const [state, action, pending] = useActionState(saveLandingPageMessages, {});

  return (
    <form action={action}>
      <FormSection title="Announcements and Daily Message" icon={<Megaphone />} className={compactFormSection}>
        <FormField label="Announcement subject (optional)" htmlFor="announcement-subject">
          <Input id="announcement-subject" name="announcementSubject" maxLength={160} disabled={pending}
            value={subject} onChange={event => setSubject(event.target.value)} />
        </FormField>
        <FormField label="Announcement content" htmlFor="announcement" description="Clear both announcement fields to hide the section.">
          <Textarea id="announcement" name="announcement" rows={4} maxLength={2000} disabled={pending}
            value={notice} onChange={event => setNotice(event.target.value)} />
        </FormField>
        <FormField label="Daily theme or Bible verse" htmlFor="daily-message" description="This stays visible until you replace it or clear it.">
          <Textarea id="daily-message" name="dailyMessage" rows={3} maxLength={1000} disabled={pending}
            value={message} onChange={event => setMessage(event.target.value)} />
        </FormField>
        <FormField label="Scripture reference (optional)" htmlFor="daily-reference">
          <Input id="daily-reference" name="dailyReference" maxLength={120} disabled={pending}
            value={reference} onChange={event => setReference(event.target.value)} placeholder="Psalm 46:10" />
        </FormField>
        {state.error && <FeedbackMessage>{state.error}</FeedbackMessage>}
        {state.message && <FeedbackMessage variant="success">{state.message}</FeedbackMessage>}
        <FormActions className={compactFormActions}>
          <Button type="submit" pendingLabel="Saving...">Save Changes</Button>
        </FormActions>
      </FormSection>
    </form>
  );
}
