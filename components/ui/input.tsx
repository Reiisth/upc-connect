"use client";
import * as React from "react";
import { useFormControl } from "./form-field-context";
import { DateCalendarField } from "./date-calendar-field";

import { cn } from "@/lib/utils";

const Input = React.forwardRef<HTMLInputElement, React.ComponentProps<"input">>(
  ({ className, type, ...props }, ref) => {
    const control = useFormControl(props);
    const dateField = type === "date" || type === "datetime-local";
    const input = (
      <input
        type={type}
        className={cn(
          "flex h-11 md:h-9 w-full min-w-0 rounded-2xl border border-slate-300 bg-white px-3 py-1.5 text-base text-slate-900 md:text-sm transition-[color,border-color,box-shadow] duration-200 placeholder:text-slate-400 hover:border-slate-400 focus-visible:border-[#5D94E8] focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-[#5D94E8]/30 aria-invalid:border-red-400 aria-invalid:focus-visible:border-red-400 aria-invalid:focus-visible:ring-red-100 disabled:cursor-not-allowed disabled:bg-slate-100 disabled:text-slate-500 disabled:opacity-70 disabled:hover:border-slate-300",
          className,
          dateField && "ui-calendar-input pr-10",
        )}
        ref={ref}
        {...control}
      />
    );
    return dateField ? <DateCalendarField disabled={props.disabled} readOnly={props.readOnly}>{input}</DateCalendarField> : input;
  },
);
Input.displayName = "Input";

export { Input };
