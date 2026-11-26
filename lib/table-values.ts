import * as React from "react";
export type TableSort = {
    column: number;
    direction: "asc" | "desc";
};
export function tableText(value: React.ReactNode): string {
    if (typeof value === "string" || typeof value === "number")
        return String(value);
    if (Array.isArray(value))
        return value.map(tableText).filter(Boolean).join(" ");
    if (!React.isValidElement<{
        children?: React.ReactNode;
        value?: unknown;
        label?: string;
        status?: string;
        outcome?: string;
        "data-sort-value"?: string | number;
    }>(value))
        return "";
    const props = value.props;
    if (props["data-sort-value"] !== undefined)
        return String(props["data-sort-value"]);
    return props.children !== undefined ? tableText(props.children) : String(props.label ?? props.status ?? props.outcome ?? props.value ?? "");
}
export function decimalParts(text: string) {
    const normalized = text.trim().replace(/^(?:PHP|₱|\$)\s*/i, "").replace(/\s*PHP$/i, "").replaceAll(",", "");
    const match = /^([+-]?\d+)(?:\.(\d+))?%?$/.exec(normalized);
    if (!match)
        return null;
    return { negative: normalized.startsWith("-"), whole: match[1], fraction: match[2] ?? "" };
}
const tableCollator = new Intl.Collator("en", { numeric: true, sensitivity: "base" });
export function compareTableValues(a: string, b: string): number {
    const first = decimalParts(a), second = decimalParts(b);
    if (first && second) {
        const places = Math.max(first.fraction.length, second.fraction.length);
        const integer = (value: NonNullable<typeof first>) => BigInt(value.whole) * BigInt(10) ** BigInt(places) + BigInt(value.fraction.padEnd(places, "0") || "0") * (value.negative ? BigInt(-1) : BigInt(1));
        const difference = integer(first) - integer(second);
        return difference < BigInt(0) ? -1 : difference > BigInt(0) ? 1 : 0;
    }
    const isDate = (value: string) => /^(?:\d{4}-\d{2}-\d{2}|(?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)\b)/i.test(value);
    if (isDate(a) && isDate(b)) {
        const firstDate = Date.parse(a), secondDate = Date.parse(b);
        if (Number.isFinite(firstDate) && Number.isFinite(secondDate))
            return firstDate - secondDate;
    }
    return tableCollator.compare(a, b);
}
export function tableCells(row: React.ReactNode) {
    return React.isValidElement<{
        children?: React.ReactNode;
    }>(row) ? React.Children.toArray(row.props.children).filter(React.isValidElement) : [];
}
/** Inspect each row once, rather than rebuilding every row's cells for every column. */
export function numericTableColumns(rows: React.ReactNode[]): number[] {
    const columns: { seen: boolean; numeric: boolean }[] = [];
    for (const row of rows) {
        const cells = tableCells(row);
        if (cells.some(cell => Boolean((cell.props as { colSpan?: number }).colSpan))) continue;
        cells.forEach((cell, index) => {
            const column = columns[index] ??= { seen: false, numeric: true };
            if (!column.numeric) return;
            const value = tableText(cell);
            if (!value || ["Unavailable", "\u2014", "-"].includes(value)) return;
            column.seen = true;
            column.numeric = decimalParts(value) !== null;
        });
    }
    return columns.flatMap((column, index) => column.seen && column.numeric ? [index] : []);
}
export function sortTableRows(rows: React.ReactNode[], sort: TableSort | null): React.ReactNode[] {
    if (!sort)
        return rows;
    const entries = rows.map((row, index) => {
        const cells = tableCells(row);
        return { row, index, group: cells.some(cell => Boolean((cell.props as { colSpan?: number }).colSpan)), value: tableText(cells[sort.column]).trim() };
    });
    type Entry = typeof entries[number];
    const compare = (a: Entry, b: Entry) => {
        if (!a.value) return b.value ? 1 : a.index - b.index;
        if (!b.value) return -1;
        return compareTableValues(a.value, b.value) * (sort.direction === "asc" ? 1 : -1) || a.index - b.index;
    };
    if (!entries.some(entry => entry.group)) return entries.sort(compare).map(entry => entry.row);
    // Keep group labels and empty states anchored while sorting their records.
    const result: React.ReactNode[] = [];
    let records: Entry[] = [];
    for (const entry of entries) {
        if (entry.group) {
            result.push(...records.sort(compare).map(item => item.row), entry.row);
            records = [];
        } else records.push(entry);
    }
    return [...result, ...records.sort(compare).map(entry => entry.row)];
}
