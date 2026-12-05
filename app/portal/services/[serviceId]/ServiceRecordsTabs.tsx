"use client";

import { useOptimistic, useTransition, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import Link from "@/components/ui/intent-link";
import { ScrollableTabs } from "@/components/ui/scrollable-tabs";
import { ServiceRecordsPanelSkeleton } from "./ServiceRecordsPanelSkeleton";

export function ServiceRecordsTabs({ tabs, activeTab, children }: {
  tabs: { id: string; label: string; href: string }[];
  activeTab: string;
  children: ReactNode;
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [selected, select] = useOptimistic(activeTab);
  const loading = pending && selected !== activeTab;

  if (tabs.length < 2) return <div className="min-w-0">{children}</div>;

  return <div className="grid min-w-0 gap-1.5">
    <ScrollableTabs label="Service records" active={selected}>
      <div className="ui-tab-list flex w-max max-w-none">
        {tabs.map(tab => <Link key={tab.id} href={tab.href} scroll={false} className="ui-tab-trigger"
          aria-current={tab.id === selected ? "page" : undefined}
          onNavigate={event => {
            event.preventDefault();
            if (tab.id === selected) return;
            startTransition(() => {
              select(tab.id);
              router.push(tab.href, { scroll: false });
            });
          }}>{tab.label}</Link>)}
      </div>
    </ScrollableTabs>
    <div aria-busy={loading || undefined} className="min-w-0">
      {loading ? <ServiceRecordsPanelSkeleton contributions={selected === "contributions"} /> : children}
    </div>
  </div>;
}
