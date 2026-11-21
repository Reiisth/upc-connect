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
    return a.localeCompare(b, "en", { numeric: true, sensitivity: "base" });
}
export function tableCells(row: React.ReactNode) {
    return React.isValidElement<{
        children?: React.ReactNode;
    }>(row) ? React.Children.toArray(row.props.children).filter(React.isValidElement) : [];
}
export function sortTableRows(rows: React.ReactNode[], sort: TableSort | null): React.ReactNode[] {
    if (!sort)
        return rows;
    // Group labels and empty states span columns; keep them in place while
    // sorting the records within each group.
    if (rows.some(row => tableCells(row).some(cell => Boolean((cell.props as { colSpan?: number }).colSpan)))) {
        const result: React.ReactNode[] = [];
        let records: React.ReactNode[] = [];
        for (const row of rows) {
            if (tableCells(row).some(cell => Boolean((cell.props as { colSpan?: number }).colSpan))) {
                result.push(...sortTableRows(records, sort), row);
                records = [];
            } else records.push(row);
        }
        return [...result, ...sortTableRows(records, sort)];
    }
    return rows.map((row, index) => ({ row, index, value: tableText(tableCells(row)[sort.column]) })).sort((a, b) => {
        if (!a.value.trim())
            return b.value.trim() ? 1 : a.index - b.index;
        if (!b.value.trim())
            return -1;
        return compareTableValues(a.value, b.value) * (sort.direction === "asc" ? 1 : -1) || a.index - b.index;
    }).map(item => item.row);
}
