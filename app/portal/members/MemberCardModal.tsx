"use client";

import { IdCardLanyard, X } from "lucide-react";
import { useId } from "react";
import { Dialog } from "@/components/ui/dialog";
import MemberCard from "../components/MemberCard";

type MemberCardModalProps = {
  onClose: () => void;
  member: Parameters<typeof MemberCard>[0]["member"];
};

export default function MemberCardModal({
  onClose,
  member,
}: MemberCardModalProps) {
  const id = useId();
  return <Dialog open onClose={onClose} labelledBy={id} className="max-w-[462px]">
      <div className="sticky top-0 z-10 mb-3 flex items-center justify-between gap-3 border-b border-slate-200 bg-white pb-3">
        <h2 id={id} className="flex items-center gap-2 font-radio-canada text-lg font-semibold text-[#203264]">
          <IdCardLanyard className="size-5 shrink-0 text-[#365FA6]" aria-hidden="true" />Member Card
        </h2>
        <button
          type="button"
          onClick={onClose}
          className="inline-flex size-9 shrink-0 items-center justify-center rounded-full text-slate-600 transition hover:bg-[#EEF3FB] hover:text-[#203264] focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#365FA6]"
          data-dialog-initial-focus
          aria-label="Close member card"
        >
          <X className="size-4" aria-hidden="true" />
        </button>

      </div>
      <MemberCard member={member} inDialog />
    </Dialog>;
}
