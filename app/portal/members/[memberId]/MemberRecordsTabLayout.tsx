import type { ReactNode } from "react";

export function MemberRecordsTabLayout({ tabStrip, children }: { tabStrip: ReactNode; children: ReactNode }) {
  return <div className="grid min-w-0 gap-1.5">
    {tabStrip}
    {children}
  </div>;
}
