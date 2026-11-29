import { LoaderCircle } from "lucide-react";

/** Keep stale results visible for context while clearly blocking their actions. */
export function LoadingOverlay({ title, description = "Please wait while the information loads.", page = false }: { title: string; description?: string; page?: boolean }) {
  return <div data-page-loading={page || undefined} className={`absolute inset-0 z-30 rounded-2xl bg-[#EEF3FB]/80 ${page ? "" : "backdrop-blur-[1px]"}`}>
    <div className={page ? "pointer-events-none fixed inset-0 flex items-center justify-center p-4" : "sticky top-32 mx-auto max-w-sm p-4"}>
      <div role="status" aria-live="polite" aria-atomic="true" className="flex w-full max-w-sm items-start gap-3 rounded-2xl border border-[#5D94E8]/30 bg-white p-4 text-[#203264] shadow-lg sm:p-5">
        <LoaderCircle aria-hidden="true" className="mt-0.5 h-5 w-5 shrink-0 animate-spin text-[#365FA6] motion-reduce:animate-none" />
        <div className="min-w-0"><p className="text-sm font-semibold sm:text-base">{title}</p><p className="mt-1 text-xs leading-relaxed text-slate-600 sm:text-sm">{description}</p></div>
      </div>
    </div>
  </div>;
}
