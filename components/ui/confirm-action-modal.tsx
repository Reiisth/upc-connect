"use client";

import { useId, type ReactNode } from "react";

import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";

type ConfirmActionModalProps = {
  children?: ReactNode;
  open: boolean;
  title: string;
  description: string;
  confirmLabel?: string;
  loadingLabel?: string;
  cancelLabel?: string;
  variant?: "default" | "danger";
  destructive?: boolean;
  loading?: boolean;
  onConfirm: () => void;
  onClose: () => void;
};

export function ConfirmActionModal({
  open, children,
  title,
  description,
  confirmLabel = "Confirm",
  loadingLabel = "Please wait...",
  cancelLabel = "Cancel",
  variant = "default",
  destructive,
  loading = false,
  onConfirm,
  onClose,
}: ConfirmActionModalProps) {
  const id = useId();
  if (!open) return null;

  return (
    <Dialog open={open} role="alertdialog" onClose={onClose} dismissible={!loading} busy={loading}
      labelledBy={`${id}-title`} describedBy={`${id}-description`}
      className="inset-auto left-1/2 top-1/2 m-0 max-w-sm -translate-x-1/2 -translate-y-1/2 p-0 shadow-md sm:p-0">
      <div className="space-y-3 p-4 sm:p-5">
        <div className="space-y-1.5">
          <h2 id={`${id}-title`} className="font-radio-canada text-base font-semibold leading-snug text-[#203264]">
            {title}
          </h2>
          <p id={`${id}-description`} className="text-sm leading-relaxed text-slate-600">
            {description}
          </p>
        </div>
        {children}
      </div>

      <div className="flex flex-col-reverse gap-2 border-t border-slate-200 bg-slate-50 px-4 py-3 sm:flex-row sm:justify-end sm:px-5">
        <Button type="button" size="sm" variant="outline" onClick={onClose} disabled={loading} data-dialog-initial-focus>
          {cancelLabel}
        </Button>
        <Button type="button" size="sm" variant={destructive || variant === "danger" ? "destructive" : "default"}
          onClick={onConfirm} disabled={loading}>
          {loading ? loadingLabel : confirmLabel}
        </Button>
      </div>
    </Dialog>
  );
}
