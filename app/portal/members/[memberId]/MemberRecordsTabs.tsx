"use client";

import { useOptimistic, useTransition, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import Link from "@/components/ui/intent-link";
import { MemberRecordsTabLayout } from "./MemberRecordsTabLayout";
import { MemberRecordsPanelSkeleton, type MemberRecordsTab } from "./MemberRecordsSkeleton";

export function MemberRecordsTabs({ tabs, activeTab, children }: {
  tabs: { id: MemberRecordsTab; label: string; href: string }[];
  activeTab: MemberRecordsTab;
  children: ReactNode;
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [selected, select] = useOptimistic(activeTab);
  const loading = pending && selected !== activeTab;

  return <MemberRecordsTabLayout tabStrip={
    <nav aria-label="Member records" className="max-w-full overflow-x-auto">
      <div className="flex w-max items-center gap-1 rounded-lg border border-[#E5EEFC] bg-white/80 p-1">
        {tabs.map(({ id, label, href }) => (
          <Link key={id} href={href} scroll={false} aria-current={selected === id ? "page" : undefined}
            onNavigate={event => {
              event.preventDefault();
              if (id === selected) return;
              startTransition(() => {
                select(id);
                router.push(href, { scroll: false });
              });
            }}
            className={`inline-flex min-h-11 shrink-0 items-center justify-center whitespace-nowrap rounded-md border border-transparent px-3 text-sm font-medium transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-[#5D94E8] md:min-h-8 ${selected === id ? "border-[#5D94E8]/30 bg-[#EEF3FB] font-semibold text-[#203264]" : "text-slate-600 hover:text-[#203264]"}`}>
            {label}
          </Link>
        ))}
      </div>
    </nav>}>
    <div aria-busy={loading || undefined} className={selected === "profile" ? "space-y-2.5" : "space-y-4 sm:space-y-5"}>
      {loading ? <MemberRecordsPanelSkeleton tab={selected} /> : children}
    </div>
  </MemberRecordsTabLayout>;
}
