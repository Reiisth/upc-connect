"use client";

import { useId, useState } from "react";
import { Checkbox } from "@/components/ui/checkbox";
import ReportChart from "./ReportChart";
import ScopedReportChart from "./ScopedReportChart";

type ServiceType = { label: string; attendance: number; completedServices: number };

export default function ServiceTypeAttendanceChart({ types, branches = [] }: {
  types: ServiceType[]; branches?: { id: string; name: string; types: ServiceType[] }[];
}) {
  const [average, setAverage] = useState(false);
  const id = useId();
  const chartData = (rows: ServiceType[]) => ({
    labels: rows.map(type => type.label),
    series: [{ label: average ? "Average attendees per service" : "Physical Check-ins", values: rows.map(type => average
      ? type.completedServices > 0 ? type.attendance / type.completedServices : null
      : type.attendance) }],
  });
  const Chart = branches.length ? ScopedReportChart : ReportChart;
  return <Chart title="Attendance by Service Type" appearance="sparkline" compactHeader horizontal
    branches={branches.map(branch => ({ id: branch.id, name: branch.name, ...chartData(branch.types) }))}
    headerActions={<label htmlFor={id} className="inline-flex min-h-11 cursor-pointer items-center gap-2 text-xs font-medium text-slate-600">
      <Checkbox id={id} checked={average} onCheckedChange={value => setAverage(value === true)} />Average per service
    </label>}
    {...chartData(types)}
    emptyMessage="There is no service-type attendance to compare in this period." />;
}
