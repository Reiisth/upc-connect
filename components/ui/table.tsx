"use client";
import * as React from "react";
import { useListState } from "@/lib/use-list-state";
import { useRouter } from "next/navigation";
import { ArrowDown, ArrowUp, ChevronsUpDown } from "lucide-react";

import { decimalParts, sortTableRows, tableCells, tableText, type TableSort } from "@/lib/table-values";
import { cn } from "@/lib/utils";
type TableState = {
    sort: TableSort | null;
    choose: (column: number) => void;
    stickyColumn: number;
    pagination?: {
        page: number;
        pageSize: number;
    };
    serverSorted: boolean;
    numeric: number[];
    setNumeric: React.Dispatch<React.SetStateAction<number[]>>;
};
const TableContext = React.createContext<TableState | null>(null);
const HeaderContext = React.createContext(false);
const ColumnContext = React.createContext(0);
function clippedText(node: React.ReactNode): React.ReactNode {
    if (typeof node === 'string' && node.trim().length > 0 && !decimalParts(node))
        return <span title={node.length > 32 ? node : undefined} onPointerEnter={event => { if (event.currentTarget.scrollWidth > event.currentTarget.clientWidth)
            event.currentTarget.title = node;
        else
            event.currentTarget.removeAttribute("title"); }} className="inline-block max-w-[min(16rem,100%)] truncate align-bottom">{node}</span>;
    if (Array.isArray(node))
        return node.map((child, index) => <React.Fragment key={index}>{clippedText(child)}</React.Fragment>);
    if (!React.isValidElement<{
        children?: React.ReactNode;
    }>(node) || node.props.children === undefined)
        return node;
    const name = typeof node.type === 'string' ? node.type : (node.type as {
        displayName?: string;
        name?: string;
    }).displayName ?? (node.type as {
        name?: string;
    }).name ?? '';
    if (/button|input|select|textarea|form|Button|Modal|Checkbox|Select|Input/.test(name) && !(node.props as {
        href?: string;
    }).href)
        return node;
    return React.cloneElement(node, {}, clippedText(node.props.children));
}
const Table = React.forwardRef<HTMLTableElement, React.HTMLAttributes<HTMLTableElement> & {
    mobileCards?: boolean;
    stateKey?: string;
    stickyColumn?: number;
    pagination?: {
        page: number;
        pageSize: number;
    };
    sort?: TableSort | null;
    onSortChange?: (sort: TableSort) => void;
    serverSorted?: boolean;
    serverSort?: {
        keys: string[];
        value: string;
        parameter?: string;
    };
}>(({ className, mobileCards = false, stateKey, stickyColumn = 0, pagination, sort: controlledSort, onSortChange, serverSorted = false, serverSort, children, ...props }, ref) => {
    const router = useRouter();
    const [savedSort, setSavedSort] = useListState(stateKey ?? "_unusedTableSort", "");
    const parsedLocal = savedSort.match(/^(\d{1,2})_(asc|desc)$/);
    const persistedSort: TableSort | null = parsedLocal ? { column: Number(parsedLocal[1]), direction: parsedLocal[2] as "asc" | "desc" } : null;
    const [localSort, setLocalSort] = React.useState<TableSort | null>(null);
    const [numeric, setNumeric] = React.useState<number[]>([]);
    const parsedServerSort = serverSort?.value.match(/^(.+)_(asc|desc)$/);
    const serverColumn = parsedServerSort ? serverSort!.keys.indexOf(parsedServerSort[1]) : -1;
    const sort: TableSort | null = serverSort ? (serverColumn >= 0 ? { column: serverColumn, direction: parsedServerSort![2] as 'asc' | 'desc' } : null) : controlledSort === undefined ? (stateKey ? persistedSort : localSort) : controlledSort;
    function choose(column: number) { const next: TableSort = { column, direction: sort?.column === column && sort.direction === 'asc' ? 'desc' : 'asc' }; setLocalSort(next); if (stateKey)
        setSavedSort(`${next.column}_${next.direction}`); onSortChange?.(next); if (serverSort && serverSort.keys[column]) {
        const url = new URL(window.location.href);
        url.searchParams.set(serverSort.parameter ?? 'sort', `${serverSort.keys[column]}_${next.direction}`);
        url.searchParams.set('page', '1');
        router.replace(url.pathname + url.search, { scroll: false });
    } }
    return <TableContext.Provider value={{ sort, choose, stickyColumn, pagination, serverSorted: serverSorted || Boolean(serverSort), numeric, setNumeric }}>
  <div tabIndex={0} role="region" aria-label={props['aria-label'] ? `${props['aria-label']} scroll area` : 'Scrollable table'} className={cn("portal-table-shell max-h-[min(70vh,44rem)] w-full overflow-auto rounded-2xl border border-slate-200 bg-white shadow-sm outline-none focus-visible:ring-2 focus-visible:ring-[#5D94E8]", mobileCards && "mobile-records-shell")}>
   <table ref={ref} role="table" className={cn("portal-table w-full text-sm tabular-nums", className, mobileCards && "mobile-records")} {...props}>{children}</table>
  </div>
 </TableContext.Provider>;
});
Table.displayName = "Table";
const TableHeader = React.forwardRef<HTMLTableSectionElement, React.HTMLAttributes<HTMLTableSectionElement>>(({ className, ...props }, ref) => (<HeaderContext.Provider value={true}><thead role="rowgroup" ref={ref} className={cn("bg-slate-50 text-left text-slate-600", className)} {...props}/></HeaderContext.Provider>));
TableHeader.displayName = "TableHeader";
const TableBody = React.forwardRef<HTMLTableSectionElement, React.HTMLAttributes<HTMLTableSectionElement>>(({ className, children, ...props }, ref) => {
    const context = React.useContext(TableContext);
    const rows = React.Children.toArray(children);
    const numeric = Array.from({ length: Math.max(0, ...rows.map(row => tableCells(row).length)) }, (_, index) => index).filter(index => {
        const values = rows.filter(row => !tableCells(row).some(cell => Boolean((cell.props as {colSpan?:number}).colSpan))).map(row => tableText(tableCells(row)[index])).filter(value => value && !['Unavailable', '\u2014', '-'].includes(value));
        return values.length > 0 && values.every(value => decimalParts(value) !== null);
    });
    const signature = numeric.join(',');
    React.useEffect(() => { context?.setNumeric(current => current.join(',') === signature ? current : numeric); }, [signature, context?.setNumeric]); // eslint-disable-line react-hooks/exhaustive-deps
    let visible = context?.serverSorted ? rows : sortTableRows(rows, context?.sort ?? null);
    if (context?.pagination) {
        const { page, pageSize } = context.pagination;
        visible = visible.slice((page - 1) * pageSize, page * pageSize);
    }
    return <tbody role="rowgroup" ref={ref} className={cn("divide-y divide-slate-200", className)} {...props}>{visible}</tbody>;
});
TableBody.displayName = "TableBody";
const TableRow = React.forwardRef<HTMLTableRowElement, React.HTMLAttributes<HTMLTableRowElement>>(({ className, children, ...props }, ref) => (<tr role="row" ref={ref} className={cn("transition hover:bg-slate-50/70", className)} {...props}>{React.Children.toArray(children).map((child, index) => <ColumnContext.Provider key={React.isValidElement(child) ? child.key ?? index : index} value={index}>{child}</ColumnContext.Provider>)}</tr>));
TableRow.displayName = "TableRow";
const TableHead = React.forwardRef<HTMLTableCellElement, React.ThHTMLAttributes<HTMLTableCellElement>>(({ className, scope = "col", children, ...props }, ref) => {
    const context = React.useContext(TableContext), header = React.useContext(HeaderContext), column = React.useContext(ColumnContext);
    const label = tableText(children).trim();
    const sortable = header && context && label && !/^(?:actions?|select)$/i.test(label);
    const selected = context?.sort?.column === column;
    const Icon = selected ? (context?.sort?.direction === "asc" ? ArrowUp : ArrowDown) : ChevronsUpDown;
    const sticky = column === context?.stickyColumn;
    const numeric = context?.numeric.includes(column);
    return <th role={scope === 'row' || scope === 'rowgroup' ? 'rowheader' : 'columnheader'} scope={scope} ref={ref} aria-sort={sortable ? (selected ? (context?.sort?.direction === 'asc' ? 'ascending' : 'descending') : 'none') : undefined} className={cn("whitespace-nowrap bg-slate-50 px-4 py-3 text-xs font-semibold uppercase tracking-wide text-slate-500", header && "sticky top-0 z-20", sticky && "sticky left-0 z-30", className, numeric && "text-right", selected && "font-bold")} {...props}>
  {sortable ? <button type="button" onClick={() => context.choose(column)} aria-label={`Sort by ${label}${selected ? `, ${context.sort?.direction === 'asc' ? 'ascending' : 'descending'}` : ''}`} className={cn("inline-flex min-h-9 w-full items-center gap-2 rounded-md text-left uppercase tracking-wide outline-none focus-visible:ring-2 focus-visible:ring-[#5D94E8]", numeric && "justify-end text-right")}><span>{children}</span><Icon aria-hidden="true" className="h-3.5 w-3.5 shrink-0"/></button> : children}
 </th>;
});
TableHead.displayName = "TableHead";
const TableCell = React.forwardRef<HTMLTableCellElement, React.TdHTMLAttributes<HTMLTableCellElement>>(({ className, children, ...props }, ref) => {
    const context = React.useContext(TableContext), column = React.useContext(ColumnContext);
    const numeric = Boolean(decimalParts(tableText(children))) || Boolean(context?.numeric.includes(column));
    const sticky = column === context?.stickyColumn && !props.colSpan;
    return <td role="cell" data-numeric={numeric || undefined} ref={ref} className={cn("px-4 py-4 align-middle text-slate-700", sticky && "sticky left-0 z-10 bg-white shadow-[1px_0_0_#e2e8f0]", className, numeric && "whitespace-nowrap text-right tabular-nums")} {...props}>{numeric ? children : clippedText(children)}</td>;
});
TableCell.displayName = "TableCell";
const TableCaption = React.forwardRef<HTMLTableCaptionElement, React.HTMLAttributes<HTMLTableCaptionElement>>(({ className, ...props }, ref) => (<caption ref={ref} className={cn("mt-4 text-sm text-slate-500", className)} {...props}/>));
TableCaption.displayName = "TableCaption";
export { Table, TableHeader, TableBody, TableRow, TableHead, TableCell, TableCaption, };
