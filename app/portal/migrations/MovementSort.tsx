"use client";

import { useRouter } from "next/navigation";
import type { TableSort } from "@/lib/table-values";
import { TableSortMenu } from "@/components/ui/table-sort-menu";

const keys = ["date", "member", "kind", "from", "to"];
const labels = ["Recorded Date", "Member", "Movement", "From", "To"];

export function MovementSort({ value }: { value: string }) {
  const router = useRouter();
  const [key, direction] = value.split("_");
  const column = keys.indexOf(key);
  const sort: TableSort | null = column >= 0 && (direction === "asc" || direction === "desc") ? { column, direction } : null;

  return <TableSortMenu sort={sort} columns={labels} label="Sort migrations" onChange={next => {
    const url = new URL(window.location.href);
    if (next) url.searchParams.set("sort", `${keys[next.column]}_${next.direction}`);
    else url.searchParams.delete("sort");
    url.searchParams.delete("page");
    router.replace(url.pathname + url.search, { scroll: false });
  }} />;
}
