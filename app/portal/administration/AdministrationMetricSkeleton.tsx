import { ListMetricCard } from "@/components/ui/list-metric-card";

export function AdministrationMetricSkeleton({ count = 4 }: { count?: number }) {
  return (
    <div aria-hidden="true" className="grid grid-cols-2 gap-3 lg:grid-cols-4">
      {Array.from({ length: count }, (_, index) => (
        <ListMetricCard key={index} featured={index === 0}
          label={<span className="inline-block h-3 w-24 max-w-full rounded bg-slate-200 motion-safe:animate-pulse" />}
          icon={<span className="block size-4 rounded bg-slate-200 motion-safe:animate-pulse sm:size-5" />}
          value={<span className="inline-block h-7 w-12 rounded bg-slate-200 motion-safe:animate-pulse sm:h-10 sm:w-16" />} />
      ))}
    </div>
  );
}
