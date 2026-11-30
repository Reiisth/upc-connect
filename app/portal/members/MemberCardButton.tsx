"use client";

import { useState, type ComponentProps } from "react";
import { ExternalLink } from "lucide-react";
import MemberCardModal from "./MemberCardModal";

export default function MemberCardButton({ member }: Pick<ComponentProps<typeof MemberCardModal>, "member">) {
  const [open, setOpen] = useState(false);
  return <>
    <button type="button" aria-haspopup="dialog" onClick={() => setOpen(true)}
      className="inline-flex min-h-6 shrink-0 items-center gap-1.5 rounded text-sm font-medium text-[#365FA6] underline-offset-4 hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#365FA6]">
      Member Card <ExternalLink className="size-3.5 shrink-0" aria-hidden="true" />
    </button>
    {open && <MemberCardModal member={member} onClose={() => setOpen(false)} />}
  </>;
}
