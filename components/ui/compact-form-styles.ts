import { standardCardPadding } from "./card";

export const compactFormSection = `rounded-3xl shadow-sm ${standardCardPadding} [&>div:first-child]:border-b [&>div:first-child]:border-slate-200 [&>div:first-child]:pb-2 [&>div:first-child>h2]:text-base [&>div:first-child>h2_svg]:size-4 max-sm:[&_input:not([type=hidden])]:h-9 max-sm:[&_input:not([type=hidden])]:text-sm max-sm:[&_button[role=combobox]]:h-9 max-sm:[&_button[role=combobox]]:text-sm max-sm:[&_.ui-attached-search]:min-h-9`;
export const compactFormGrid = "grid gap-4 sm:grid-cols-2";
export const compactFormActions = "pt-3 max-sm:[&>a]:min-h-9 max-sm:[&>button]:min-h-9 max-sm:[&>a]:text-xs max-sm:[&>button]:text-xs";
