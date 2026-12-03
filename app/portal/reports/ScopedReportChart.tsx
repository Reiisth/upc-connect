"use client";

import { useId, useRef, useState } from "react";
import { Select } from "@/components/ui/select";
import ReportChart, { type ReportChartProps, type ReportChartSeries } from "./ReportChart";

export type BranchChartData = Pick<ReportChartProps, "labels" | "series" | "centerValue"> & { unavailable?: boolean };
type BranchChart = { id: string; name: string } & BranchChartData;

/** Choices contain only the authorized aggregates supplied by the server page. */
export default function ScopedReportChart({ branches = [], headerActions, loadBranchAction, ...props }: ReportChartProps & {
  branches?: BranchChart[]; allowSeriesSelection?: boolean; loadBranchAction?: (id: string) => Promise<BranchChartData>;
}) {
  const id = useId();
  const [branchId, setBranchId] = useState("");
  const [loaded, setLoaded] = useState<BranchChartData | null>(null);
  const request = useRef(0);
  const branch = branches.find(branch => branch.id === branchId);
  const source = branch ? loaded ?? branch : props;
  const series = source.series;
  function selectBranch(value: string) {
    const revision = ++request.current;
    setBranchId(value);
    setLoaded(null);
    if (value && loadBranchAction) {
      void loadBranchAction(value).then(
        data => { if (revision === request.current) setLoaded(data); },
        () => { if (revision === request.current) setLoaded({ labels: [], series: [], unavailable: true }); },
      );
    }
  }
  return <ReportChart {...props} labels={series.length ? source.labels : []} series={series} centerValue={source.centerValue}
    emptyMessage={branch && loadBranchAction && !loaded ? "Loading branch data…" : (loaded ?? branch)?.unavailable ? "Data is unavailable for this branch." : props.emptyMessage}
    headerActions={<div className="flex flex-wrap items-center gap-x-4 gap-y-1">
      {branches.length > 0 && <div className="flex items-center gap-2">
        <label htmlFor={`${id}-branch`} className="text-xs font-medium text-slate-600">Branch</label>
        <Select id={`${id}-branch`} className="w-40 max-w-full text-sm" value={branch?.id ?? ""} onChange={event => selectBranch(event.target.value)}>
          <option value="">All branches</option>
          {branches.map(branch => <option key={branch.id} value={branch.id}>{branch.name}</option>)}
        </Select>
      </div>}
      {headerActions}
    </div>} />;
}
