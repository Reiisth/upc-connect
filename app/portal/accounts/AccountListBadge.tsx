import { StatusBadge } from "@/components/ui/status-badge";
export function AccountListBadge({ items, label, empty = "None" }: { items: string[]; label: string; empty?: string }) {
  const [firstItem] = items;
  if (!firstItem) return <span className="text-sm text-slate-500">{empty}</span>;
  if (items.length === 1) return <StatusBadge className="border border-slate-300 bg-transparent">{firstItem}</StatusBadge>;

  return (
    <details className="min-w-0">
      <summary className="inline-flex max-w-full cursor-pointer list-none items-center gap-1.5 rounded-full border border-slate-300 bg-transparent px-2.5 py-1 text-xs font-medium text-slate-700 hover:border-slate-500 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary [&::-webkit-details-marker]:hidden"
        aria-label={`${firstItem} and ${items.length - 1} more: ${label}`}>
        <span className="truncate" title={firstItem}>{firstItem}</span>
        <span className="shrink-0 tabular-nums">+{items.length - 1}</span>
      </summary>
      <ul aria-label={label} className="mt-2 space-y-1 text-xs text-slate-700">
        {items.map((item, index) => <li key={index} className="break-words">{item}</li>)}
      </ul>
    </details>
  );
}
