"use client";
import { useListState } from "@/lib/use-list-state";
import type { TableSort } from "@/lib/table-values";

export function useTableSort(columns: readonly string[], onChange?: () => void, stateKey = "columnSort") {
  const [value, setValue] = useListState(stateKey, "");
  const match = /^(\d+)_(asc|desc)$/.exec(value);
  const sort: TableSort | null = match && Number(match[1]) < columns.length ? { column: Number(match[1]), direction: match[2] as "asc" | "desc" } : null;
  return { sort, onChange(next: TableSort | null) { setValue(next ? `${next.column}_${next.direction}` : ""); onChange?.(); } };
}
