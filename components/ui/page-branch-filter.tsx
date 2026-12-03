"use client";

import { useId } from "react";
import { usePortalBranch } from "@/components/portal-branch-context";
import { useListState } from "@/lib/use-list-state";
import { FormField } from "./form-field";
import { Select } from "./select";

type Branch = { id: string; name: string };

export function usePageBranchFilter(options?: readonly Branch[], key = "branchFilter") {
  const portal = usePortalBranch();
  const [local, setLocal] = useListState(key, "all");
  const branches = options ?? portal.branches;
  const branch = branches.some(option => option.id === local) ? local : "all";
  return {
    branch: portal.branchId ?? branch,
    localBranch: portal.branchId ? "all" : branch,
    showBranch: portal.branchId === null,
    setBranch: setLocal,
  };
}

export function PageBranchFilter({ branches, value, defaultValue, onChange, name, label = "Branch" }: {
  branches?: readonly Branch[];
  value?: string;
  defaultValue?: string;
  onChange?: (value: string) => void;
  name?: string;
  label?: string;
}) {
  const portal = usePortalBranch();
  const id = useId();
  const options = branches ?? portal.branches;
  if (portal.branchId || !options.length) return null;
  const all = name ? "" : "all";
  return <FormField label={label} htmlFor={id}>
    <Select id={id} name={name} value={value} defaultValue={defaultValue ?? all} onChange={event => onChange?.(event.target.value)}>
      <option value={all}>All branches</option>
      {options.map(branch => <option key={branch.id} value={branch.id}>{branch.name}</option>)}
    </Select>
  </FormField>;
}
