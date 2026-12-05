"use client";
import { memberRecordsHref } from "@/lib/member-history-navigation";

import { useTableSort } from "@/components/ui/use-table-sort";
import { TableSortMenu } from "@/components/ui/table-sort-menu";
import { memberNameSortKey } from "@/lib/member-name";
import { TableFilters } from "@/components/ui/table-filters";
import { PageBranchFilter, usePageBranchFilter } from "@/components/ui/page-branch-filter";

import { FeedbackMessage } from "@/components/ui/feedback-message";

import { SearchInput, TableToolbar } from "@/components/ui/table-toolbar";


import {
  ExternalLink,
  CheckCircle2,
  Pencil,
  Plus,
  Search,
  SearchX,
} from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState, useTransition } from "react";
import Link from "@/components/ui/intent-link";
import { useRouter } from "next/navigation";

import MemberAutocomplete from "../contributions/MemberAutocomplete";
import { Button } from "@/components/ui/button";
import { ClearFiltersButton } from "@/components/ui/clear-filters-button";
import { EmptyState } from "@/components/ui/empty-state";
import { FormActions } from "@/components/ui/form-actions";
import { FormField } from "@/components/ui/form-field";
import { FormSection } from "@/components/ui/form-section";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { StatusBadge } from "@/components/ui/status-badge";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { TableActionButton } from "@/components/ui/table-action-button";
import { TableColumnFilter } from "@/components/ui/table-column-filter";
import { TimeField } from "@/components/ui/time-field";
import { VisitorAttendanceForm } from "./VisitorAttendanceForm";

import { saveAttendanceRecord, searchAttendanceMembers } from "./actions";
import { formatManilaTimestamp, toManilaDateTimeValue } from "@/lib/manila-time";
import { formatAttendanceStatus, isVisitingMember, formatMemberName, type AttendanceMemberRow, type AttendanceStatus } from "./types";

type AttendanceViewProps = {
  serviceId: string;
  visitingBranches?: { id: string; name: string }[];
  serviceBranchId?: string;
  rows: AttendanceMemberRow[];
  canRecord: boolean;
  canCorrect: boolean;
  manualOnly?: boolean;
};

type AttendanceFilter = "all" | AttendanceStatus | "unrecorded";

const statusVariants: Record<
  AttendanceStatus | "unrecorded",
  "success" | "warning" | "info" | "muted"
> = {
  present: "success",
  unrecorded: "muted",
  excused: "info",
  absent: "muted",
};

export default function AttendanceView({
  serviceId,
  visitingBranches = [],
  serviceBranchId = "",
  rows,

  canRecord,
  canCorrect,
  manualOnly = false,
}: AttendanceViewProps) {
  const router = useRouter();
  const editor = useRef<HTMLFormElement>(null);
  const statusControl = useRef<HTMLSelectElement>(null);
  const [lookupBranch, setLookupBranch] = useState("");
  const [manualTab, setManualTab] = useState<"members" | "visiting" | "visitors">("members");
  const manualPanel = useRef<HTMLDivElement | null>(null);
  const previousPanelHeight = useRef<number | null>(null);
  const panelAnimation = useRef<Animation | null>(null);
  const attachManualPanel = useCallback((panel: HTMLDivElement | null) => {
    manualPanel.current = panel;
    if (!panel || previousPanelHeight.current === null) return;
    const from = previousPanelHeight.current;
    previousPanelHeight.current = null;
    panelAnimation.current?.cancel();
    const to = panel.getBoundingClientRect().height;
    if (Math.abs(from - to) < 1 || !panel.animate || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    panelAnimation.current = panel.animate([{ height: `${from}px` }, { height: `${to}px` }],
      { duration: 180, easing: "ease-out" });
  }, [manualTab]);
  const [lookupMessage, setLookupMessage] = useState("");
  const [lookupBusy, setLookupBusy] = useState(false);
  const [lookupOpen, setLookupOpen] = useState(false);
  const [lookup, setLookup] = useState("");
  const [lookupRows, setLookupRows] = useState<AttendanceMemberRow[]>([]);
  useEffect(() => {
    let cancelled = false;
    if (!canRecord || !lookupBranch || lookup.trim().length < 2 || !lookupOpen) return;
    const timer = setTimeout(async () => {
      setLookupBusy(true);
      try {
        const members = await searchAttendanceMembers(serviceId, lookup, lookupBranch);
        if (!cancelled) {
          setLookupRows(members.map(member => ({ member, attendance: null, isCurrentlyEligible: true })));
          setLookupMessage(members.length ? "" : "No eligible members found.");
        }
      } catch (error) {
        if (!cancelled) setLookupMessage(error instanceof Error ? error.message : "Unable to search members.");
      } finally { if (!cancelled) setLookupBusy(false); }
    }, 300);
    return () => { cancelled = true; clearTimeout(timer); };
  }, [lookup, lookupBranch, serviceId, canRecord, lookupOpen]);
  const selectionRows = useMemo(() => [...rows, ...lookupRows.filter(found => !rows.some(row => row.member.id === found.member.id))], [rows, lookupRows]);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] =
    useState<AttendanceFilter>("all");
  const [selectedMemberId, setSelectedMemberId] = useState("");
  const [selectedStatus, setSelectedStatus] =
    useState<AttendanceStatus>("present");
  const [checkInTime, setCheckInTime] = useState("");
  const [errorMessage, setErrorMessage] = useState<string | null>(
    null,
  );
  const [successMessage, setSuccessMessage] = useState<string | null>(
    null,
  );
  const [isPending, startTransition] = useTransition();

  const { branch, localBranch, setBranch, showBranch } = usePageBranchFilter();
  const filteredRows = useMemo(() => {
    const normalizedSearch = search.trim().toLowerCase();

    return rows.filter((row) => {
      const matchesSearch =
        !normalizedSearch ||
        formatMemberName(row.member)
          .toLowerCase()
          .includes(normalizedSearch);
      const rowStatus = row.attendance?.status ?? "unrecorded";
      const matchesStatus =
        statusFilter === "all" || rowStatus === statusFilter;

      return matchesSearch && matchesStatus && (localBranch === "all" || row.member.churchBranchId === localBranch);
    });
  }, [rows, search, statusFilter, localBranch]);
  const hasClearableFilters = Boolean(search.trim() || statusFilter !== "all" || localBranch !== "all");
  function clearFilters() {
    setBranch("all");
    setSearch("");
    setStatusFilter("all");
  }

  const recordableRows = useMemo(
    () => {
      return selectionRows.filter((row) => row.attendance
        ? canCorrect : canRecord && row.isCurrentlyEligible);
    },
    [canCorrect, canRecord, selectionRows],
  );

  const canEdit = canRecord || canCorrect;
  const showVisitingFields = canRecord && (!manualOnly || manualTab === "visiting");
  const showMemberField = !manualOnly || manualTab === "members";
  const visitingPresentOnly = manualOnly && manualTab === "visiting";
  const pickerRows = manualOnly ? recordableRows.filter(row => row.member.churchBranchId === serviceBranchId) : recordableRows;
  const visitingOptions = manualOnly && showVisitingFields
    ? recordableRows.filter(row => row.member.churchBranchId === lookupBranch &&
        (row.member.id === selectedMemberId || lookupRows.some(found => found.member.id === row.member.id)))
    : [];
  const memberOptions = (options: AttendanceMemberRow[]) => options.map(({ member }) => ({
    id: member.id, fullName: formatMemberName(member), churchBranchId: member.churchBranchId,
    homeBranchName: member.homeBranchName ?? undefined, isArchived: member.isArchived,
  }));

  function selectMember(row: AttendanceMemberRow, focusEditor = false) {
    setSelectedMemberId(row.member.id);
    setSelectedStatus(row.attendance?.status ?? "present");
    const storedTime = row.attendance?.checkInTime ? toManilaDateTimeValue(row.attendance.checkInTime) : "";
    setCheckInTime(manualOnly ? storedTime.slice(11) : storedTime);
    setErrorMessage(null);
    setSuccessMessage(null);
    if (focusEditor) {
      editor.current?.scrollIntoView({ block: "start", behavior: "auto" });
      statusControl.current?.focus({ preventScroll: true });
    }
  }

  function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (!selectedMemberId) {
      setErrorMessage("Select a member before saving attendance.");
      return;
    }

    const formData = new FormData(event.currentTarget);
    setErrorMessage(null);
    setSuccessMessage(null);

    startTransition(async () => {
      try {
        await saveAttendanceRecord(serviceId, formData);
        setSuccessMessage("Attendance was saved successfully.");
        router.refresh();
      } catch (error) {
        setErrorMessage(
          error instanceof Error
            ? error.message
            : "Attendance could not be saved.",
        );
      }
    });
  }

  const columnLabels = ["Member","Status","Check-in Time","Method","Recorded By","Actions"];
  const tableSort = useTableSort(columnLabels);
  return (
    <div className={manualOnly ? "space-y-4 sm:space-y-6" : "space-y-6"}>
      {manualOnly && canRecord && <div className="ui-tab-list grid w-full grid-cols-3 bg-background sm:flex sm:w-fit sm:flex-wrap" role="group" aria-label="Attendance type">
        {([{ id: "members", label: "Members" }, { id: "visiting", label: "Visiting Members" }, { id: "visitors", label: "Visitors" }] as const).map(tab =>
          <button key={tab.id} type="button" className="ui-tab-trigger aria-pressed:border-slate-200 aria-pressed:bg-white aria-pressed:shadow-sm max-sm:whitespace-normal max-sm:px-1.5 max-sm:text-xs" aria-pressed={manualTab === tab.id} disabled={isPending}
            onClick={() => {
              if (manualTab === tab.id) return;
              previousPanelHeight.current = manualPanel.current?.getBoundingClientRect().height ?? null;
              setManualTab(tab.id);
              setSelectedMemberId("");
              setSelectedStatus("present");
              setCheckInTime("");
              setLookupBranch("");
              setLookup("");
              setLookupRows([]);
              setLookupMessage("");
              setLookupBusy(false);
              setLookupOpen(false);
              setErrorMessage(null);
              setSuccessMessage(null);
            }}>{tab.label}</button>)}
      </div>}
      <div ref={manualOnly ? attachManualPanel : undefined}
        className={manualOnly ? "max-sm:[&_input:not([type=hidden])]:h-9 max-sm:[&_input:not([type=hidden])]:text-sm max-sm:[&_button]:min-h-9 max-sm:[&_button]:py-1.5 max-sm:[&_button]:text-xs max-sm:[&_[role=combobox]:is(button)]:h-9 max-sm:[&_.ui-attached-search]:min-h-9" : undefined}>
      {manualOnly && manualTab === "visitors" ? <VisitorAttendanceForm serviceId={serviceId} /> : canEdit ? (
        <FormSection
          title={manualOnly ? undefined : "Manual Attendance"}
          className={manualOnly ? "border-0 p-0" : undefined}
          description={
            manualOnly ? undefined : canRecord && canCorrect
              ? "Record attendance for a non-archived Active or Inactive member or correct an existing record. Manual records use the current account as the recorder."
              : canRecord
                ? "Record attendance for a non-archived Active or Inactive member from any home branch. New manual records use the current account as the recorder. Existing records require the attendance.correct permission."
                : "Correct existing attendance records. New records require the attendance.record permission."
          }
        >
          <form ref={editor} id="attendance-entry" tabIndex={-1} onSubmit={handleSubmit}
            className={manualOnly ? "scroll-mt-4 space-y-4 sm:space-y-5" : "scroll-mt-4 space-y-5"}>
            <input type="hidden" name="attendance_record_id"
              value={selectionRows.find((row) => row.member.id === selectedMemberId)?.attendance?.id ?? ""} />
            {showVisitingFields && <div className="grid gap-4 md:grid-cols-2">
              <FormField label="Visiting Member Branch" htmlFor="attendance-lookup-branch">
                <Select id="attendance-lookup-branch" value={lookupBranch} disabled={isPending} onChange={event => {
                  setLookupBranch(event.target.value); setLookup(""); setLookupRows([]); setLookupMessage(""); setLookupBusy(false); setLookupOpen(false); setSelectedMemberId("");
                }}>
                  <option value="">Select a branch</option>
                  {visitingBranches.filter(branch => !manualOnly || branch.id !== serviceBranchId).map(branch => <option key={branch.id} value={branch.id}>{branch.name}</option>)}
                </Select>
              </FormField>
              <FormField label="Find Visiting Member" htmlFor="attendance-lookup" description={manualOnly ? undefined : "Select a branch, then type at least two characters to search."}>
                {manualOnly ? <MemberAutocomplete key={lookupBranch} id="attendance-lookup" branchId={serviceBranchId}
                  disabled={!lookupBranch || isPending} members={memberOptions(visitingOptions)} value={selectedMemberId}
                  onChange={memberId => {
                    const row = visitingOptions.find(item => item.member.id === memberId);
                    if (row) selectMember(row); else setSelectedMemberId("");
                  }}
                  onQueryChange={value => {
                    setLookup(value);
                    setLookupRows([]);
                    setLookupMessage("");
                    setLookupBusy(false);
                    setLookupOpen(true);
                  }}
                  resultsMessage={lookup.trim().length < 2 ? "Type at least 2 characters."
                    : lookupMessage || (lookupBusy || !lookupRows.length ? "Searching..." : "No selectable members.")} />
                : <div className="relative">
                  <Search className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-slate-400" />
                  <Input id="attendance-lookup" type="search" className="pl-9" value={lookup} autoComplete="off" disabled={!lookupBranch || isPending}
                    onChange={event => { setLookup(event.target.value); setLookupRows([]); setLookupMessage(""); setLookupBusy(false); setLookupOpen(true); }}
                    onKeyDown={event => { if (event.key === "Enter") event.preventDefault(); if (event.key === "Escape") setLookupOpen(false); }}
                    placeholder={lookupBranch ? "Type at least 2 characters" : "Select a branch first"} />
                  {lookupOpen && lookupBranch && lookup.trim().length >= 2 && <div className="absolute z-20 mt-1 max-h-64 w-full overflow-auto rounded-xl border border-slate-200 bg-white p-1 shadow-lg">
                    {lookupBusy && <p role="status" className="p-3 text-sm text-slate-500">Searching...</p>}
                    {!lookupBusy && lookupRows.map(row => <button key={row.member.id} type="button" className="block w-full rounded-lg px-3 py-2 text-left text-sm hover:bg-[#EEF3FB] focus:bg-[#EEF3FB]" onClick={() => {
                      selectMember(selectionRows.find(item => item.member.id === row.member.id) ?? row); setLookup(formatMemberName(row.member)); setLookupOpen(false);
                    }}>{formatMemberName(row.member)}</button>)}
                    {!lookupBusy && lookupMessage && <p role="status" className="p-3 text-sm text-slate-500">{lookupMessage}</p>}
                  </div>}
                </div>}
              </FormField>
            </div>}
            <div className={manualOnly && !visitingPresentOnly
              ? "grid gap-4 md:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_minmax(13rem,1.4fr)]"
              : "grid gap-4 md:grid-cols-3"}>
              {showMemberField && <FormField
                label="Member"
                htmlFor="attendance-member"
                required
              >
                <fieldset disabled={isPending || pickerRows.length === 0}>
                  <MemberAutocomplete id="attendance-member" branchId={serviceBranchId}
                    members={memberOptions(pickerRows)}
                    value={selectedMemberId} onChange={memberId => {
                      const row = recordableRows.find(item => item.member.id === memberId);
                      if (row) selectMember(row); else setSelectedMemberId("");
                    }} />
                </fieldset>
              </FormField>}

              {visitingPresentOnly ? <input type="hidden" name="attendance_status" value="present" /> : <FormField
                label="Attendance Status"
                htmlFor="attendance-status"
                required
              >
                <Select
                  ref={statusControl}
                  id="attendance-status"
                  name="attendance_status"
                  value={selectedStatus}
                  onChange={(event) =>
                    setSelectedStatus(
                      event.target.value as AttendanceStatus,
                    )
                  }
                  disabled={isPending}
                  required
                >
                  <option value="present">Present</option>
                  <option value="excused">Excused</option>
                  <option value="absent">Absent</option>
                </Select>
              </FormField>}

              <FormField
                label={manualOnly ? "Check-in Time" : "Check-in Time (Manila)"}
                htmlFor="attendance-check-in"
                description={manualOnly ? undefined : "Leave blank for excused attendance or to use the current time."}
              >
                {manualOnly ? <TimeField id="attendance-check-in" name="check_in_time" value={checkInTime}
                  onChange={setCheckInTime} disabled={isPending} /> : <Input
                  id="attendance-check-in"
                  name="check_in_time"
                  type="datetime-local"
                  step="1"
                  value={checkInTime}
                  onChange={(event) => setCheckInTime(event.target.value)}
                  disabled={isPending}
                />}
              </FormField>
            </div>

            {errorMessage && (
              <FeedbackMessage>{errorMessage}</FeedbackMessage>
            )}

            {successMessage && (
              <FeedbackMessage variant="success">{successMessage}</FeedbackMessage>
            )}

            <FormActions>
              {!manualOnly && <span className="mr-auto text-sm text-slate-500">
                Method: Manual
              </span>}

              <Button
                type="submit"
                className={manualOnly ? "w-full sm:w-auto" : undefined}
                disabled={
                  isPending ||
                  !selectedMemberId ||
                  recordableRows.length === 0
                }
              >
                {isPending ? "Saving..." : "Save Attendance"}
              </Button>
            </FormActions>
          </form>
        </FormSection>
      ) : (
        <EmptyState
          icon={<CheckCircle2 className="h-5 w-5" />}
          title="View-only attendance access"
          description="Your account can review attendance for this service but cannot add or correct records."
        />
      )}
      </div>

      {!manualOnly && <>{canCorrect && !canRecord && recordableRows.length === 0 && (
        <p className="text-sm text-slate-500">
          No existing attendance records are available for correction. An
          account with attendance.record must add the first record for a
          member.
        </p>
      )}

      <div className="space-y-4">
        <TableToolbar>
          <SearchInput
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Search by member name..."
              aria-label="Search attendance members"
            />

        <TableFilters activeCount={Number(statusFilter !== "all") + Number(localBranch !== "all")}><PageBranchFilter label="Member branch" value={localBranch} onChange={setBranch} /><TableColumnFilter label="Attendance Status" value={statusFilter} onChange={(value) => setStatusFilter(value as AttendanceFilter)} options={[{ value: "all", label: "All statuses" }, { value: "present", label: "Present" }, { value: "excused", label: "Excused" }, { value: "absent", label: "Absent (recorded)" }, { value: "unrecorded", label: "No record (current roster)" }]} /></TableFilters>
<TableSortMenu sort={tableSort.sort} onChange={tableSort.onChange} columns={columnLabels.filter(label => label !== "Actions")} label="Sort attendance" />
{hasClearableFilters && <ClearFiltersButton onClick={clearFilters} />}
</TableToolbar>

        {rows.length === 0 ? (
          <EmptyState
            icon={<SearchX className="h-5 w-5" />}
            title={
              search.trim() || statusFilter !== "all"
                ? "No matching members"
                : "No eligible members"
            }
            description={
              search.trim() || statusFilter !== "all"
                ? "No attendance rows match your current search or status filter."
                  : "No current eligible members or historical attendance records are available for this service."
            }
          />
        ) : (
          <Table  mobileCards className="min-w-[1050px]" sort={tableSort.sort} onSortChange={tableSort.onChange} mobileLabels={columnLabels} mobileSortInToolbar>
            <TableHeader>
              <TableRow>
                <TableHead>Member</TableHead>
                <TableHead>Status</TableHead>
                <TableHead>Check-in Time</TableHead>
                <TableHead>Method</TableHead>
                <TableHead>Recorded By</TableHead>
                <TableHead data-actions-column aria-label="Row actions" />
              </TableRow>
            </TableHeader>

            <TableBody>
              {filteredRows.length === 0 ? (
                <TableRow><TableCell colSpan={6}><p role="status" className="py-3 text-center text-sm text-slate-500">No attendance rows match the current filters.</p></TableCell></TableRow>
              ) : filteredRows.map((row) => {
                const rowStatus = row.attendance?.status ?? "unrecorded";
                const visiting = isVisitingMember(row.member.churchBranchId, serviceBranchId);
                const homeBranch = showBranch || (visiting && row.member.churchBranchId !== branch)
                  ? row.member.homeBranchName ?? "Home branch unknown" : null;
                const branchSubtitle = [visiting ? "Visiting Member" : null, homeBranch].filter(Boolean).join(" · ");

                return (
                  <TableRow key={row.member.id} mobile={{title:formatMemberName(row.member),avatarName:formatMemberName(row.member),memberStatus:row.member.memberStatus,subtitle:branchSubtitle || undefined,href:memberRecordsHref(row.member.id, "attendance", { returnTo: `/portal/services/${serviceId}/attendance` }),linkLabel:"View History",details:row.member.isArchived ? <p className="text-xs text-slate-500">Historical attendee - Archived member</p> : null}}>
                    <TableCell data-label="Member" data-sort-value={memberNameSortKey(formatMemberName(row.member), row.member.lastName)}>
                      <Link preserveContext href={memberRecordsHref(row.member.id, "attendance", { returnTo: `/portal/services/${serviceId}/attendance` })} className="inline-flex items-center gap-1.5 font-medium text-[#203264] hover:text-[#365FA6] hover:underline">
                        {formatMemberName(row.member)}<ExternalLink className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                      </Link>
                      {branchSubtitle && <p className="text-xs text-slate-500">{branchSubtitle}</p>}
                      {row.member.memberStatus === "inactive" && <p className="text-xs text-slate-500">Inactive Member</p>}
                      {!row.isCurrentlyEligible && (row.member.isArchived || !["active", "inactive"].includes(row.member.memberStatus ?? "")) && <p className="text-xs text-slate-500">Historical attendee{row.member.isArchived ? " · Archived" : ""}</p>}
                    </TableCell>

                    <TableCell data-label="Status">
                      <StatusBadge variant={statusVariants[rowStatus]}>
                        {row.attendance
                          ? formatAttendanceStatus(row.attendance.status)
                          : "No record (current roster)"}
                      </StatusBadge>
                    </TableCell>

                    <TableCell data-label="Check-in time" className="whitespace-nowrap">
                      {row.attendance?.checkInTime
                        ? formatManilaTimestamp(row.attendance.checkInTime)
                        : "—"}
                    </TableCell>

                    <TableCell data-label="Method">
                      {row.attendance?.method
                        ? formatAttendanceStatus(row.attendance.method)
                        : "—"}
                    </TableCell>

                    <TableCell data-label="Recorded by">
                      {row.attendance?.recordedByName ??
                        (row.attendance?.recordedBy
                          ? "Staff account"
                          : "—")}
                    </TableCell>

                    <TableCell data-label="Actions">
                      {row.attendance && canCorrect ? (
                        <TableActionButton
                          type="button"
                          onClick={() => selectMember(row, true)}
                          icon={<Pencil />}
                        >
                          Correct
                        </TableActionButton>
                      ) : !row.attendance && canRecord && row.isCurrentlyEligible ? (
                        <TableActionButton
                          type="button"
                          onClick={() => selectMember(row, true)}
                          icon={<Plus />}
                        >
                          Record
                        </TableActionButton>
                      ) : (
                        <span className="text-sm text-slate-400">
                          View only
                        </span>
                      )}
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        )}
      </div></>}
    </div>
  );
}
