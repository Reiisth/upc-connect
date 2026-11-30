"use client";

import { useFormStatus } from "react-dom";
import { LoaderCircle } from "lucide-react";
import * as React from "react";
import { Slot } from "@radix-ui/react-slot";
import { cva, type VariantProps } from "class-variance-authority";

import { cn } from "@/lib/utils";

const buttonVariants = cva(
  "inline-flex select-none items-center justify-center gap-1.5 whitespace-normal rounded-2xl border border-transparent bg-clip-padding text-sm font-medium transition md:whitespace-nowrap focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-[#5D94E8]/50 disabled:pointer-events-none disabled:opacity-50 [&_svg]:pointer-events-none [&_svg]:size-4 [&_svg]:shrink-0",
  {
    variants: {
      variant: {
        default:
          "bg-[#365FA6] text-white hover:bg-[#203264]",

        destructive:
          "border border-red-200 bg-red-50 text-red-700 hover:bg-red-100",

        outline:
          "border border-slate-300 bg-white text-slate-700 hover:bg-slate-50",

        secondary:
          "border border-slate-300 bg-white text-slate-700 hover:bg-slate-50",

        ghost:
          "bg-transparent text-slate-600 hover:bg-slate-100",

        link:
          "text-[#203264] underline-offset-4 hover:underline",
      },

      size: {
        default: "min-h-11 px-3 py-2 md:min-h-9 md:h-9",
        sm: "min-h-11 px-2.5 py-2 text-sm md:min-h-8 md:h-8 md:py-0",
        lg: "min-h-11 px-5 py-2.5 text-base",
        icon: "h-11 w-11 md:h-9 md:w-9",
      },
    },

    defaultVariants: {
      variant: "default",
      size: "default",
    },
  },
);

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement>,
  VariantProps<typeof buttonVariants> {
  asChild?: boolean;
  loading?: boolean;
  pendingLabel?: string;
}

function containsSpinner(children: React.ReactNode): boolean {
  return React.Children.toArray(children).some(child => {
    if (!React.isValidElement<{className?: string; children?: React.ReactNode}>(child)) return false;
    return Boolean(child.props.className?.includes("animate-spin")) || containsSpinner(child.props.children);
  });
}

const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant, size, asChild = false, loading = false, pendingLabel, children, disabled, ...props }, ref) => {
    const { pending } = useFormStatus();
    const busy = loading || (props.type === "submit" && pending);
    const Comp = asChild ? Slot : "button";
    return (
      <Comp
        className={cn(buttonVariants({ variant, size, className }))}
        ref={ref}
        {...props}
        disabled={disabled || busy}
        aria-busy={busy || undefined}
      >
        {asChild ? children : <>{busy && !containsSpinner(children) && <LoaderCircle aria-hidden="true" className="animate-spin motion-reduce:animate-none" />}{busy ? pendingLabel ?? children : children}</>}
      </Comp>
    );
  },
);
Button.displayName = "Button";

export { Button, buttonVariants };
