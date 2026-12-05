"use client";

import { useRef, useState, useTransition, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { FeedbackMessage } from "@/components/ui/feedback-message";
import { FormField } from "@/components/ui/form-field";
import { Input } from "@/components/ui/input";
import { TimeField } from "@/components/ui/time-field";
import { saveVisitorAttendance } from "./actions";

export function VisitorAttendanceForm({ serviceId }: { serviceId: string }) {
  const router = useRouter();
  const request = useRef<string | null>(null);
  const [pending, start] = useTransition();
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [checkInTime, setCheckInTime] = useState("");

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    const requestId = request.current ?? (request.current = crypto.randomUUID());
    setMessage("");
    setError("");
    start(async () => {
      try {
        const result = await saveVisitorAttendance(serviceId, requestId, data);
        if (result.error) {
          setError(result.error);
          return;
        }
        request.current = null;
        form.reset();
        setCheckInTime("");
        setMessage("Visitor checked in.");
        router.refresh();
      } catch {
        setError("Unable to record visitor attendance. Try again.");
      }
    });
  }

  return <form onSubmit={submit} onChange={() => { request.current = null; }} className="space-y-4">
    <fieldset disabled={pending} className="grid gap-4 sm:grid-cols-2">
      <FormField label="Visitor name" htmlFor="attendance-visitor-name" required>
        <Input id="attendance-visitor-name" name="visitor_name" maxLength={160} required />
      </FormField>
      <FormField label="Check-in time" htmlFor="attendance-visitor-time">
        <TimeField id="attendance-visitor-time" name="check_in_time" value={checkInTime}
          onChange={value => { request.current = null; setCheckInTime(value); }} disabled={pending} />
      </FormField>
    </fieldset>
    {error && <FeedbackMessage>{error}</FeedbackMessage>}
    {message && <FeedbackMessage variant="success">{message}</FeedbackMessage>}
    <div className="flex justify-end"><Button type="submit" className="w-full sm:w-auto" disabled={pending}>{pending ? "Saving..." : "Check in visitor"}</Button></div>
  </form>;
}
