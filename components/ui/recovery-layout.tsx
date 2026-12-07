import Image from "next/image";
import Link from "next/link";
import type { ReactNode } from "react";

export function RecoveryLayout({ children, subtitle = "Unified Portal" }: { children: ReactNode; subtitle?: string }) {
  return (
    <div className="flex min-h-dvh flex-col bg-[#EEF3FB]">
      <header className="border-b border-[#DCE7F8] bg-white/95">
        <div className="mx-auto flex min-h-16 max-w-6xl items-center px-4 py-2 sm:px-6 lg:px-8">
          <Link href="/" className="inline-flex min-w-0 items-center gap-1 rounded-lg focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary">
            <Image src="/upc-logo.webp" alt="" width={42} height={42} priority className="size-10 shrink-0 object-contain" />
            <span className="min-w-0">
              <span className="block font-heading text-base font-semibold leading-none text-[#203264] sm:text-lg">UPC CONNECT</span>
              <span className={subtitle === "Unified Portal" ? "-mt-0.5 block text-xs leading-none text-slate-600" : "block text-xs leading-none text-slate-600"}>{subtitle}</span>
            </span>
          </Link>
        </div>
      </header>
      <main className="flex flex-1 items-center justify-center bg-[radial-gradient(ellipse_at_top_right,#D9E8FC,transparent_62%)] px-4 py-8 sm:px-6 sm:py-12">
        <div className="w-full max-w-md">{children}</div>
      </main>
    </div>
  );
}
