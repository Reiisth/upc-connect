import { WorkspaceTabs, WorkspaceTabsSkeleton } from "@/components/ui/workspace-tabs";

const views = [
  { key: "follow-ups", label: "Follow-ups" },
  { key: "inactivity", label: "Attendance Monitoring" },
] as const;

export function MemberCareTabs({ active, canViewOther }: {
  active: "follow-ups" | "inactivity";
  canViewOther: boolean;
}) {
  return <WorkspaceTabs label="Member Care" active={active}
    tabs={views.filter(view => canViewOther || view.key === active).map(view => ({ ...view, href: `/portal/${view.key}` }))} />;
}

export function MemberCareTabsSkeleton() {
  return <WorkspaceTabsSkeleton labels={views.map(view => view.label)} />;
}
