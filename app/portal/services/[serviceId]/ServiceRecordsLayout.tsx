import type { ReactNode } from "react";
import Form from "next/form";
import { Button } from "@/components/ui/button";
import { Card, CardContent, standardCardPadding } from "@/components/ui/card";
import Link from "@/components/ui/intent-link";
import { SearchInput, TableToolbar } from "@/components/ui/table-toolbar";

export function ServiceRecordsSummary({ metrics }: { metrics: { label: string; value: string }[] }) {
  return <Card><CardContent className={standardCardPadding}>
    <dl className="grid grid-cols-3 gap-3">
      {metrics.map(({ label, value }) => <div key={label} className="min-w-0">
        <dt className="text-sm text-slate-500">{label}</dt>
        <dd className="break-words text-xl font-semibold tabular-nums text-[#203264] sm:text-3xl">{value}</dd>
      </div>)}
    </dl>
  </CardContent></Card>;
}

export function ServiceRecordsSearch({ tab, search, detailPath, returnTo, clearHref, label, placeholder, actions }: {
  tab: "attendance" | "contributions";
  search: string;
  detailPath: string;
  returnTo?: string;
  clearHref: string;
  label: string;
  placeholder: string;
  actions?: ReactNode;
}) {
  return <TableToolbar actions={actions}>
    <Form key={search} action={detailPath} scroll={false} role="search" className="flex min-w-0 flex-wrap items-center gap-2">
      <input type="hidden" name="tab" value={tab} />
      {returnTo && <input type="hidden" name="returnTo" value={returnTo} />}
      <SearchInput name="search" defaultValue={search} maxLength={100} placeholder={placeholder} aria-label={label} />
      <Button size="sm" type="submit" variant="outline">Search</Button>
      {search && <Link href={clearHref} scroll={false} className="text-sm font-medium text-primary hover:underline">Clear search</Link>}
    </Form>
  </TableToolbar>;
}
