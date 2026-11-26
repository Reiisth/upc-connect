"use client";
import { useId } from "react";
import { Select } from "./select";
export function TableColumnFilter({ label, value, options, onChange }: {
    label: string;
    value: string;
    options: {
        value: string;
        label: string;
    }[];
    onChange: (value: string) => void;
}) {
    const id = useId();
    return <div className="space-y-1.5"><label htmlFor={id} className="text-sm font-medium text-slate-700">{label}</label>
 <Select className={value !== options[0]?.value ? "border-[#5D94E8] bg-[#F4F8FF]" : undefined} id={id} aria-label={`Filter ${label}`} value={value} onChange={event => onChange(event.target.value)}>{options.map(option => <option key={option.value} value={option.value}>{option.label}</option>)}</Select></div>;
}
