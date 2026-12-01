"use client";

import { useOptimistic, useTransition, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import Link from "@/components/ui/intent-link";
import { ScrollableTabs } from "@/components/ui/scrollable-tabs";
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
    <ScrollableTabs label="Member records" active={selected}>
      <div className="ui-tab-list flex w-max max-w-none">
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
            className="ui-tab-trigger">
            {label}
          </Link>
        ))}
      </div>
    </ScrollableTabs>}>
    <div aria-busy={loading || undefined} className={selected === "profile" ? "space-y-2.5" : "space-y-4 sm:space-y-5"}>
      {loading ? <MemberRecordsPanelSkeleton tab={selected} /> : children}
    </div>
  </MemberRecordsTabLayout>;
}
