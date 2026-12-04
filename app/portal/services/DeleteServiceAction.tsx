"use client";

import { Trash2 } from "lucide-react";
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { ConfirmActionModal } from "@/components/ui/confirm-action-modal";
import { FeedbackMessage } from "@/components/ui/feedback-message";
import { TableActionButton } from "@/components/ui/table-action-button";
import { listContextReturnHref } from "@/lib/list-context-navigation";
import { deleteService } from "./actions";

export function DeleteServiceAction({ serviceId, name, onDetailPage = false }: {
  serviceId: string;
  name: string;
  onDetailPage?: boolean;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [error, setError] = useState("");
  const [pending, startTransition] = useTransition();

  function promptDelete() {
    setError("");
    setOpen(true);
  }

  function confirmDelete() {
    setError("");
    startTransition(async () => {
      try {
        const result = await deleteService(serviceId);
        if (result.error) {
          setError(result.error);
          return;
        }
        setOpen(false);
        if (onDetailPage) router.replace(listContextReturnHref("/portal/services", window.location.search));
        else router.refresh();
      } catch {
        setError("Couldn’t delete this service. Refresh and try again.");
      }
    });
  }

  return <>
    {onDetailPage
      ? <Button type="button" size="sm" variant="outline" onClick={promptDelete}><Trash2 />Delete service</Button>
      : <TableActionButton type="button" variant="danger" data-keep-menu-open icon={<Trash2 />} onClick={promptDelete}>Delete service</TableActionButton>}
    <ConfirmActionModal open={open} title="Delete service?"
      description={`Permanently delete “${name}” and its attendance records? Contributions will be kept and marked with the deleted service’s name.`}
      confirmLabel="Delete service" loadingLabel="Deleting…" destructive loading={pending}
      onClose={() => setOpen(false)} onConfirm={confirmDelete}>
      {error && <FeedbackMessage>{error}</FeedbackMessage>}
    </ConfirmActionModal>
  </>;
}
