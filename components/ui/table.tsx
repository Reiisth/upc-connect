"use client";
import * as React from "react";
import { RecordMobileCard, type RecordMobileSummary } from "./record-mobile-card";
import { RowActionsMenu } from "./row-actions-menu";
import { TableSortMenu } from "./table-sort-menu";
import { LoadingOverlay } from "./loading-overlay";
import { useListState } from "@/lib/use-list-state";
import { useRouter } from "next/navigation";
import { ArrowDown, ArrowUp, ChevronsUpDown } from "lucide-react";

import { decimalParts, sortTableRows, numericTableColumns, tableText, type TableSort } from "@/lib/table-values";
import { cn } from "@/lib/utils";
type TableState = {
    sort: TableSort | null;
    choose: (column: number) => void;
    stickyColumn: number;
    mobileCards: boolean;
    mobileLabels: readonly string[];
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
    mobileLabels?: string[];
    mobileSortInToolbar?: boolean;
    stateKey?: string;
    stickyColumn?: number;
    pagination?: {
        page: number;
        pageSize: number;
    };
    sort?: TableSort | null;
    onSortChange?: (sort: TableSort | null) => void;
    serverSorted?: boolean;
    serverSort?: {
        keys: string[];
        value: string;
        parameter?: string;
    };
}>(({ className, mobileCards = false, mobileLabels = [], mobileSortInToolbar = false, stateKey, stickyColumn = 0, pagination, sort: controlledSort, onSortChange, serverSorted = false, serverSort, children, ...props }, ref) => {
    const router = useRouter();
    const [navigating, startNavigation] = React.useTransition();
    const shell = React.useRef<HTMLDivElement>(null);
    React.useEffect(() => {
        const element = shell.current;
        if (!element) return;
        const update = () => {
            const head = element.querySelector('thead');
            const firstRow = element.querySelector('tbody tr');
            const row = head?.querySelector('tr') ?? firstRow;
            const cells = row ? Array.from(row.children) : [];
            const pinStart = cells.slice(0, stickyColumn).reduce((sum, cell) => sum + cell.getBoundingClientRect().width, 0);
            const overlapX = String(element.scrollLeft > pinStart + 0.5);
            // On desktop the individual cells stick, while the thead scrolls away.
            const headerCell = head?.querySelector('th');
            const cellBottom = headerCell?.getBoundingClientRect().bottom;
            const headerBottom = cellBottom || head?.getBoundingClientRect().bottom;
            const overlapY = String(Boolean(headerBottom && firstRow && firstRow.getBoundingClientRect().top < headerBottom - 0.5));
            if (element.dataset.overlapX !== overlapX) element.dataset.overlapX = overlapX;
            if (element.dataset.overlapY !== overlapY) element.dataset.overlapY = overlapY;
        };
        let frame: number | null = null;
        const schedule = () => {
            if (!window.requestAnimationFrame) { update(); return; }
            if (frame === null) frame = window.requestAnimationFrame(() => { frame = null; update(); });
        };
        update();
        element.addEventListener('scroll', schedule, { passive: true });
        window.addEventListener('scroll', schedule, { passive: true });
        window.addEventListener('resize', schedule);
        const resize = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(schedule) : null;
        resize?.observe(element);
        if (element.firstElementChild) resize?.observe(element.firstElementChild);
        const mutation = typeof MutationObserver !== 'undefined' ? new MutationObserver(schedule) : null;
        mutation?.observe(element, { childList: true, subtree: true });
        return () => {
            element.removeEventListener('scroll', schedule);
            window.removeEventListener('scroll', schedule);
            window.removeEventListener('resize', schedule);
            if (frame !== null) window.cancelAnimationFrame(frame);
            resize?.disconnect();
            mutation?.disconnect();
        };
    }, [stickyColumn]);

    const [savedSort, setSavedSort] = useListState(stateKey ?? "_unusedTableSort", "");
    const parsedLocal = savedSort.match(/^(\d{1,2})_(asc|desc)$/);
    const persistedSort: TableSort | null = parsedLocal ? { column: Number(parsedLocal[1]), direction: parsedLocal[2] as "asc" | "desc" } : null;
    const [localSort, setLocalSort] = React.useState<TableSort | null>(null);
    const [numeric, setNumeric] = React.useState<number[]>([]);
    const parsedServerSort = serverSort?.value.match(/^(.+)_(asc|desc)$/);
    const serverColumn = parsedServerSort ? serverSort!.keys.indexOf(parsedServerSort[1]) : -1;
    const sort: TableSort | null = serverSort ? (serverColumn >= 0 ? { column: serverColumn, direction: parsedServerSort![2] as 'asc' | 'desc' } : null) : controlledSort === undefined ? (stateKey ? persistedSort : localSort) : controlledSort;
    function applySort(next: TableSort | null) {
        setLocalSort(next);
        if (stateKey) setSavedSort(next ? `${next.column}_${next.direction}` : "");
        onSortChange?.(next);
        if (serverSort && (!next || serverSort.keys[next.column])) {
            const url = new URL(window.location.href);
            if (next) url.searchParams.set(serverSort.parameter ?? "sort", `${serverSort.keys[next.column]}_${next.direction}`);
            else url.searchParams.delete(serverSort.parameter ?? "sort");
            url.searchParams.set("page", "1");
            startNavigation(() => router.replace(url.pathname + url.search, { scroll: false }));
        }
    }
    function choose(column: number) {
        applySort(sort?.column === column && sort.direction === "desc" ? null : { column, direction: sort?.column === column ? "desc" : "asc" });
    }
    return <TableContext.Provider value={{ sort, choose, stickyColumn, mobileCards, mobileLabels, pagination, serverSorted: serverSorted || Boolean(serverSort), numeric, setNumeric }}>
  {mobileCards && !mobileSortInToolbar && mobileLabels.length > 0 && <div className="mb-2 flex justify-end sm:hidden"><TableSortMenu sort={sort} onChange={applySort} columns={mobileLabels.filter(label => !/^(actions?|select)$/i.test(label))} label="Sort records" /></div>}
  <div ref={shell} tabIndex={0} role="region" aria-label={props['aria-label'] ? `${props['aria-label']} scroll area` : 'Scrollable table'} className={cn("portal-table-shell relative max-h-[min(70vh,44rem)] w-full overflow-auto rounded-2xl border border-slate-200 bg-white outline-none focus-visible:ring-2 focus-visible:ring-[#5D94E8]", mobileCards && "mobile-records-shell")}>
   {navigating && <LoadingOverlay title="Updating records..." />}
   <table aria-busy={navigating || undefined} inert={navigating} ref={ref} role="table" className={cn("portal-table w-full text-sm tabular-nums", className, mobileCards && "mobile-records")} {...props}>{children}</table>
  </div>
 </TableContext.Provider>;
});
Table.displayName = "Table";
const TableHeader = React.forwardRef<HTMLTableSectionElement, React.HTMLAttributes<HTMLTableSectionElement>>(({ className, ...props }, ref) => (<HeaderContext.Provider value={true}><thead role="rowgroup" ref={ref} className={cn("bg-slate-50 text-left text-slate-600", className)} {...props}/></HeaderContext.Provider>));
TableHeader.displayName = "TableHeader";
const TableBody = React.forwardRef<HTMLTableSectionElement, React.HTMLAttributes<HTMLTableSectionElement>>(({ className, children, ...props }, ref) => {
    const context = React.useContext(TableContext);
    const rows = React.useMemo(() => React.Children.toArray(children), [children]);
    const numeric = React.useMemo(() => numericTableColumns(rows), [rows]);
    const signature = numeric.join(',');
    React.useEffect(() => { context?.setNumeric(current => current.join(',') === signature ? current : numeric); }, [signature, context?.setNumeric]); // eslint-disable-line react-hooks/exhaustive-deps
    let visible = React.useMemo(() => context?.serverSorted ? rows : sortTableRows(rows, context?.sort ?? null), [rows, context?.serverSorted, context?.sort?.column, context?.sort?.direction]); // eslint-disable-line react-hooks/exhaustive-deps
    if (context?.pagination) {
        const { page, pageSize } = context.pagination;
        visible = visible.slice((page - 1) * pageSize, page * pageSize);
    }
    return <tbody role="rowgroup" ref={ref} className={cn("divide-y divide-slate-200", className)} {...props}>{visible}</tbody>;
});
TableBody.displayName = "TableBody";
const TableRow = React.forwardRef<HTMLTableRowElement, React.HTMLAttributes<HTMLTableRowElement> & { mobile?: RecordMobileSummary }>(({ className, children, mobile, ...props }, ref) => {
    const context = React.useContext(TableContext);
    const cells = React.Children.toArray(children);
    const responsive = Boolean(context?.mobileCards && mobile);
    const fields: {label:string;value:React.ReactNode}[] = [];
    const actions: React.ReactNode[] = [];
    if (responsive) cells.forEach((cell, index) => {
        if (!React.isValidElement<{children?:React.ReactNode;"data-label"?:string}>(cell)) return;
        const label = cell.props["data-label"] ?? context?.mobileLabels[index] ?? "Details";
        if (/^actions?$/i.test(label)) actions.push(cell.props.children);
        else if (index !== context?.stickyColumn) fields.push({label,value:cell.props.children});
    });
    const summary = mobile && mobile.meta === undefined ? {...mobile,meta:fields.find(field => /^(amount|status|outcome|baptism type)$/i.test(field.label))?.value} : mobile;
    return <>
      <tr data-desktop-record={responsive || undefined} role="row" ref={ref} className={cn("transition hover:bg-slate-50/70", className)} {...props}>{cells.map((child, index) => <ColumnContext.Provider key={React.isValidElement(child) ? child.key ?? index : index} value={index}>{child}</ColumnContext.Provider>)}</tr>
      {responsive && summary && <tr data-mobile-record="true" role="row" className="hidden"><td role="cell" colSpan={Math.max(cells.length,1)}><RecordMobileCard summary={summary} fields={fields} actions={actions.map((action,index)=><React.Fragment key={index}>{action}</React.Fragment>)} /></td></tr>}
    </>;
});
TableRow.displayName = "TableRow";
const TableHead = React.forwardRef<HTMLTableCellElement, React.ThHTMLAttributes<HTMLTableCellElement> & { "data-actions-column"?: boolean }>(({ className, scope = "col", children, ...props }, ref) => {
    const context = React.useContext(TableContext), header = React.useContext(HeaderContext), column = React.useContext(ColumnContext);
    const label = tableText(children).trim();
    const sortable = header && context && label && !/^(?:actions?|select)$/i.test(label);
    const selected = context?.sort?.column === column;
    const Icon = selected ? (context?.sort?.direction === "asc" ? ArrowUp : ArrowDown) : ChevronsUpDown;
    const sticky = column === context?.stickyColumn;
    const numeric = context?.numeric.includes(column);
    return <th data-pinned={sticky || undefined} role={scope === 'row' || scope === 'rowgroup' ? 'rowheader' : 'columnheader'} scope={scope} ref={ref} aria-sort={sortable ? (selected ? (context?.sort?.direction === 'asc' ? 'ascending' : 'descending') : 'none') : undefined} className={cn("whitespace-nowrap bg-slate-50 px-4 py-2 text-xs font-semibold uppercase tracking-wide text-slate-500", header && "sticky top-0 z-20", sticky && "sticky left-0 z-30", className, numeric && "text-right", selected && "font-bold", props["data-actions-column"] && "w-12 px-2")} {...props}>
  {sortable ? <button type="button" onClick={() => context.choose(column)} title={selected && context?.sort?.direction === "desc" ? "Remove sorting and restore default order" : "Sort this column"} aria-label={`Sort by ${label}${selected ? `, ${context.sort?.direction === 'asc' ? 'ascending' : 'descending'}` : ''}`} className={cn("inline-flex min-h-8 w-full items-center gap-2 rounded-md text-left uppercase tracking-wide outline-none focus-visible:ring-2 focus-visible:ring-[#5D94E8]", numeric && "justify-end text-right")}><span>{children}</span><Icon aria-hidden="true" className="h-3.5 w-3.5 shrink-0"/>{selected && <span className="text-[10px] font-medium normal-case tracking-normal text-[#365FA6]">{context.sort?.direction === "asc" ? "Ascending" : "Descending"}</span>}</button> : children}
 </th>;
});
TableHead.displayName = "TableHead";
function hasRowActions(children: React.ReactNode): boolean {
    return React.Children.toArray(children).some(child => {
        if (!React.isValidElement<{ children?: React.ReactNode }>(child)) return false;
        if (child.type === "a" || child.type === "button") return true;
        if (typeof child.type === "string" || child.type === React.Fragment) return hasRowActions(child.props.children);
        return true;
    });
}

const TableCell = React.forwardRef<HTMLTableCellElement, React.TdHTMLAttributes<HTMLTableCellElement> & {"data-label"?: string}>(({ className, children, ...props }, ref) => {
    const context = React.useContext(TableContext), column = React.useContext(ColumnContext);
    if (/^actions?$/i.test(props["data-label"] ?? "")) {
        return <td role="cell" ref={ref} className={cn("w-12 px-2 py-2 text-right align-middle", className)} {...props}>
            {hasRowActions(children) && <RowActionsMenu>{children}</RowActionsMenu>}
        </td>;
    }
    const numeric = Boolean(decimalParts(tableText(children))) || Boolean(context?.numeric.includes(column));
    const sticky = column === context?.stickyColumn && !props.colSpan;
    // Cover scrolling headers and their shadows while keeping the pinned header above its own cells.
    return <td data-pinned={sticky || undefined} role="cell" data-numeric={numeric || undefined} ref={ref} className={cn("px-4 py-3 align-middle text-slate-700", sticky && "sticky left-0 z-[25] bg-white", className, numeric && "whitespace-nowrap text-right tabular-nums")} {...props}>{numeric ? children : clippedText(children)}</td>;
});
TableCell.displayName = "TableCell";
const TableCaption = React.forwardRef<HTMLTableCaptionElement, React.HTMLAttributes<HTMLTableCaptionElement>>(({ className, ...props }, ref) => (<caption ref={ref} className={cn("mt-4 text-sm text-slate-500", className)} {...props}/>));
TableCaption.displayName = "TableCaption";
export { Table, TableHeader, TableBody, TableRow, TableHead, TableCell, TableCaption, };
