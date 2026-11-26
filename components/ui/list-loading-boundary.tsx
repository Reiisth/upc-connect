import type { ReactNode } from "react";
import { LoadingOverlay } from "./loading-overlay";

export function ListLoadingBoundary({ busy, title = "Updating information...", children }: { busy: boolean; title?: string; children: ReactNode }) {
  return <div className="relative min-h-32">
    {busy && <LoadingOverlay title={title} />}
    <div aria-busy={busy || undefined} inert={busy} className={`space-y-4 transition-opacity ${busy ? "opacity-40" : ""}`}>{children}</div>
  </div>;
}
