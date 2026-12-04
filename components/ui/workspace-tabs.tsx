import Link from "./intent-link";
import { Skeleton } from "./skeleton";

const layout = "flex flex-wrap gap-x-5 border-b border-slate-200 sm:gap-x-7";
const item = "-mb-px flex min-h-11 items-center border-b-2 border-transparent py-2 text-sm";

export function WorkspaceTabs({ label, active, tabs }: {
  label: string;
  active: string;
  tabs: readonly { key: string; label: string; href: string }[];
}) {
  return <nav aria-label={label} className={layout}>
    {tabs.map(view => (
      <Link key={view.key} href={view.href}
        className={`${item} font-medium text-slate-600 transition-colors hover:text-primary focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-primary aria-[current=page]:border-primary aria-[current=page]:font-semibold aria-[current=page]:text-primary`}
        aria-current={view.key === active ? "page" : undefined}>
        {view.label}
      </Link>
    ))}
  </nav>;
}

export function WorkspaceTabsSkeleton({ labels }: { labels: readonly string[] }) {
  return <div aria-hidden="true" className={layout}>
    {labels.map(label => <div key={label} className={item}>
      <span className="relative">
        <span className="invisible font-medium">{label}</span>
        <Skeleton className="absolute inset-x-0 top-1/2 h-3 -translate-y-1/2" />
      </span>
    </div>)}
  </div>;
}
