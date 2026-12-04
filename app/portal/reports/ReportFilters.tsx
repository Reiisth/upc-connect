"use client";

import { useState, type ReactNode } from "react";
import { Filter } from "lucide-react";
import { Button } from "@/components/ui/button";
import { BranchCard } from "@/components/ui/branch-card";
import { FormField } from "@/components/ui/form-field";
import { Input } from "@/components/ui/input";
import { PageBranchFilter } from "@/components/ui/page-branch-filter";
import { Select } from "@/components/ui/select";
import type { AnalyticsBranch } from "@/lib/analytics/types";
import { REPORT_PRESETS, type ReportFilterValues } from "./filters";


export default function ReportFilters({ branches, values, onFiltersChange, context, action = "/portal/reports", showBranchFilter = true }: {
  branches: readonly AnalyticsBranch[]; values: ReportFilterValues; onFiltersChange?: () => void; action?: string; context?: ReactNode; showBranchFilter?: boolean;
}) {
  const [preset, setPreset] = useState(values.preset);
  const form = <form action={action} method="get" onChange={onFiltersChange} onSubmit={event => {
      const tab = event.currentTarget.elements.namedItem("tab") as HTMLInputElement | null;
      if (tab) tab.value = new URLSearchParams(window.location.search).get("tab") ?? "";
      onFiltersChange?.();
    }}
      className="grid min-w-0 items-end gap-4 sm:grid-cols-2 xl:grid-cols-3" aria-label="Dashboard filters">
      <input type="hidden" name="tab" />
      <FormField label="Date Range" htmlFor="report-range">
        <Select id="report-range" name="range" value={preset} onChange={(event) => setPreset(event.target.value as typeof preset)}>
          {REPORT_PRESETS.map((item) => <option key={item.value} value={item.value}>{item.label}</option>)}
        </Select>
      </FormField>
      <FormField label="Group Trends By" htmlFor="report-grouping">
        <Select id="report-grouping" name="grouping" defaultValue={values.grouping}>
          <option value="day">Daily</option><option value="week">Weekly</option><option value="month">Monthly</option>
        </Select>
      </FormField>
      {showBranchFilter && <PageBranchFilter branches={branches} name="branch" defaultValue={values.branch} />}
      <Button type="submit" disabled={!branches.length} className="w-full"><Filter className="h-4 w-4" />Apply filters</Button>
      <div className={preset === "custom" ? "grid gap-4 sm:col-span-2 sm:grid-cols-2 xl:col-span-3" : "hidden"}>
        <FormField label="From" htmlFor="report-from">
          <Input id="report-from" name="from" type="date" min="0001-01-01" defaultValue={values.from} required={preset === "custom"} disabled={preset !== "custom"} />
        </FormField>
        <FormField label="To" htmlFor="report-to">
          <Input id="report-to" name="to" type="date" min="0001-01-01" defaultValue={values.to} required={preset === "custom"} disabled={preset !== "custom"} />
        </FormField>
      </div>
    </form>;
  const dateLabel = REPORT_PRESETS.find(item => item.value === values.preset)?.label ?? "Date range";
  return <BranchCard branches={branches} context={context} range={{from:values.from,to:values.to,label:dateLabel,controls:form}} />;
}
