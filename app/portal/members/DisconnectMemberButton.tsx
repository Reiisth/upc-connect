"use client";
import { useState } from "react";
import { Unplug } from "lucide-react";
import { Button } from "@/components/ui/button";
import { TableActionButton } from "@/components/ui/table-action-button";
import { ConfirmActionModal } from "@/components/ui/confirm-action-modal";
import { disconnectMember } from "./actions";
export function DisconnectMemberButton({
  memberId,
  memberName,
  boxed = false,
}: {
  memberId: string;
  memberName: string;
  boxed?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);

  async function handleDisconnect() {
    setLoading(true);

    try {
      await disconnectMember(memberId);
      setOpen(false);
    } finally {
      setLoading(false);
    }
  }

  return (
    <>
      {boxed ? <Button type="button" variant="outline" onClick={() => setOpen(true)}><Unplug />Disconnect</Button> : (      <TableActionButton
        type="button"
        variant="danger"
        icon={<Unplug />}
        onClick={() => setOpen(true)}
      >
        Disconnect
      </TableActionButton>)}

      <ConfirmActionModal
        open={open}
        title="Disconnect member?"
        description={`${memberName} will no longer be linked to their current login account. Their member profile and records will remain in the system.`}
        confirmLabel="Disconnect"
        variant="danger"
        loading={loading}
        onConfirm={handleDisconnect}
        onClose={() => {
          if (!loading) setOpen(false);
        }}
      />
    </>
  );
}
