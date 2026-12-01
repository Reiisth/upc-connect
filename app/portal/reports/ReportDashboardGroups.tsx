"use client";

import { useId, useState, type ReactNode } from "react";
import { Card, CardContent } from "@/components/ui/card";
import { ScrollableTabs } from "@/components/ui/scrollable-tabs";

/** Only the selected group mounts its charts; filters and AI stay outside this panel. */
export default function ReportDashboardGroups({ groups }: {
  groups: { id: string; label: string; content: ReactNode }[];
}) {
  const [selected, setSelected] = useState("membership");
  const prefix = useId();
  const active = groups.find(group => group.id === selected) ?? groups[0];
  if (!active) return null;
  return <div className="min-w-0 space-y-4">
    <ScrollableTabs label="Dashboard sections" active={active.id}>
      <div role="tablist" aria-label="Dashboard chart groups" className="ui-tab-list flex w-max max-w-none">
        {groups.map((group, index) => <button key={group.id} type="button" role="tab"
          id={`${prefix}-tab-${group.id}`} aria-controls={`${prefix}-panel`}
          aria-selected={active.id === group.id} tabIndex={active.id === group.id ? 0 : -1}
          onClick={() => setSelected(group.id)}
          onKeyDown={event => {
            const next = event.key === "ArrowRight" ? (index + 1) % groups.length : event.key === "ArrowLeft" ? (index - 1 + groups.length) % groups.length : event.key === "Home" ? 0 : event.key === "End" ? groups.length - 1 : null;
            if (next === null) return;
            event.preventDefault(); setSelected(groups[next].id);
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
