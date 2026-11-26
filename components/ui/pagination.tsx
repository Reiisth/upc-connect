import Link from "next/link";
import { Button } from "./button";

type Props = { page: number; pageSize: number; total: number; label: string; noun?: string } & (
  { onPageChange: (page: number) => void; hrefForPage?: never } |
  { hrefForPage: (page: number) => string; onPageChange?: never }
);

export function Pagination({ page, pageSize, total, label, noun = "records", onPageChange, hrefForPage }: Props) {
  if (!total) return null;
  const pages = Math.max(1, Math.ceil(total / pageSize));
  const current = Math.max(1, Math.min(page, pages));
  const compact = "max-sm:h-9 max-sm:min-h-9 max-sm:px-2.5 max-sm:text-xs";
  function control(target: number, text: string, disabled: boolean) {
    if (hrefForPage) {
      return disabled
        ? <Button type="button" variant="outline" size="sm" className={compact} disabled>{text}</Button>
        : <Button variant="outline" size="sm" className={compact} asChild><Link href={hrefForPage(target)}>{text}</Link></Button>;
    }
    return <Button type="button" variant="outline" size="sm" className={compact} disabled={disabled} onClick={() => onPageChange(target)}>{text}</Button>;
  }
  return <nav aria-label={label} className="flex flex-col gap-2 sm:gap-3 sm:flex-row sm:items-center sm:justify-between">
    <p role="status" aria-live="polite" className="text-xs text-slate-500 sm:text-sm">Showing {(current - 1) * pageSize + 1}-{Math.min(current * pageSize, total)} of {total} {noun}</p>
    <div className="flex items-center justify-between gap-2 sm:justify-start [&>button]:min-w-16 [&>a]:min-w-16 sm:[&>button]:min-w-20 sm:[&>a]:min-w-20">
      {control(current - 1, "Previous", current === 1)}
      <span className="text-xs text-slate-500 sm:text-sm">Page {current} of {pages}</span>
      {control(current + 1, "Next", current === pages)}
    </div>
  </nav>;
}
