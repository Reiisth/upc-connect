"use client";

import { useId, useState, type ReactNode } from "react";
import { Card, CardContent } from "@/components/ui/card";
import { ScrollableTabs } from "@/components/ui/scrollable-tabs";

/** Only the selected group mounts its charts; filters and AI stay outside this panel. */
export default function ReportDashboardGroups({ groups, initialTab }: {
  groups: { id: string; label: string; content: ReactNode }[];
  initialTab?: string;
}) {
  const [selected, setSelected] = useState(initialTab ?? "membership");
  const prefix = useId();
  const active = groups.find(group => group.id === selected) ?? groups[0];
  if (!active) return null;
  function selectTab(id: string) {
    setSelected(id);
    const url = new URL(window.location.href);
    if (id === "membership") url.searchParams.delete("tab");
    else url.searchParams.set("tab", id);
    window.history.replaceState(null, "", url.pathname + url.search + url.hash);
    window.dispatchEvent(new Event("portal:list-state"));
  }
  return <div className="min-w-0 space-y-4">
    <ScrollableTabs label="Dashboard sections" active={active.id}>
      <div role="tablist" aria-label="Dashboard chart groups" className="ui-tab-list flex w-max max-w-none">
        {groups.map((group, index) => <button key={group.id} type="button" role="tab"
          id={`${prefix}-tab-${group.id}`} aria-controls={`${prefix}-panel`}
          aria-selected={active.id === group.id} tabIndex={active.id === group.id ? 0 : -1}
          onClick={() => selectTab(group.id)}
          onKeyDown={event => {
            const next = event.key === "ArrowRight" ? (index + 1) % groups.length : event.key === "ArrowLeft" ? (index - 1 + groups.length) % groups.length : event.key === "Home" ? 0 : event.key === "End" ? groups.length - 1 : null;
            if (next === null) return;
            event.preventDefault(); selectTab(groups[next].id);
            document.getElementById(`${prefix}-tab-${groups[next].id}`)?.focus({ preventScroll: true });
          }}
          className="ui-tab-trigger">
          {group.label}
        </button>)}
      </div>
    </ScrollableTabs>
    <Card className="min-w-0">
      <CardContent id={`${prefix}-panel`} role="tabpanel" aria-labelledby={`${prefix}-tab-${active.id}`} tabIndex={0} className="min-w-0 p-4 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#5D94E8] sm:p-6">
        {active.content}
      </CardContent>
    </Card>
  </div>;
}
