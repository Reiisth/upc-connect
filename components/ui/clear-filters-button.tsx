import { Button } from "@/components/ui/button";
import { X } from "lucide-react";

export function ClearFiltersButton({
  onClick,
  className,
  iconOnlyOnMobile = true,
}: {
  onClick: () => void;
  className?: string;
  iconOnlyOnMobile?: boolean;
}) {
  return (
    <Button
      type="button"
      variant="ghost"
      size="sm"
      onClick={onClick}
      aria-label={iconOnlyOnMobile ? "Clear filters" : undefined}
      title={iconOnlyOnMobile ? "Clear filters" : undefined}
      className={`h-auto min-h-11 rounded-lg px-1 py-2 text-sm font-medium text-slate-600 hover:bg-transparent hover:text-[#203264] hover:underline md:min-h-9 ${className ?? ""}`}
    >
      {iconOnlyOnMobile && <X aria-hidden="true" className="h-3.5 w-3.5 sm:hidden" />}
      <span className={iconOnlyOnMobile ? "max-sm:sr-only" : undefined}>Clear filters</span>
    </Button>
  );
}
