"use client";
import { Droplets, Flame } from "lucide-react";
import { compactFormActions, compactFormGrid, compactFormSection } from "@/components/ui/compact-form-styles";
import { FeedbackMessage } from "@/components/ui/feedback-message";


import MemberAutocomplete from "../contributions/MemberAutocomplete";
import Link from "@/components/ui/intent-link";
import { WorkingContextField } from "@/components/ui/working-context-field";
import { useActionState, useLayoutEffect, useState } from "react";
import { useFormStatus } from "react-dom";

import { Button } from "@/components/ui/button";
import { FormActions } from "@/components/ui/form-actions";
import { FormField } from "@/components/ui/form-field";
import { FormSection } from "@/components/ui/form-section";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";

import {
  BAPTISM_TYPES,
  formatBaptismType,
  initialBaptismActionState,
  isActiveMember,
  type BaptismAction,
  type BaptismBranch,
  type BaptismFormValues,
  type BaptismMemberOption,
  type BaptismType,
} from "./types";

type BaptismFormProps = {
  branches: BaptismBranch[];
  members: BaptismMemberOption[];
  action: BaptismAction;
  submitLabel: string;
  allowedBaptismTypes?: readonly BaptismType[];
  values?: BaptismFormValues;
  existingMemberName?: string;
};

const defaultValues: BaptismFormValues = {
  memberId: "",
  baptismType: "water",
  baptismDate: "",
  churchBranchId: "",
  officiatedBy: "",
  location: "",
  notes: "",
};

export function BaptismForm(props:BaptismFormProps) {
  const [session,setSession]=useState(0);
  // Cache Components hides routes with Activity instead of unmounting them.
  // A fresh child also clears useActionState and the autocomplete's local query.
  useLayoutEffect(()=>()=>setSession(current=>current+1),[]);
  return <BaptismFormFields key={session} {...props} onReset={()=>setSession(current=>current+1)}/>;
}

function BaptismFormFields({
  branches,
  members,
  action,
  submitLabel,
  allowedBaptismTypes = BAPTISM_TYPES,
  values,
  existingMemberName, onReset,
}: BaptismFormProps & {onReset:()=>void}) {
  const formValues = values ?? defaultValues;
  const initialBaptismType = allowedBaptismTypes.includes(
    formValues.baptismType,
  )
    ? formValues.baptismType
    : allowedBaptismTypes[0] ?? formValues.baptismType;
  const [branchId, setBranchId] = useState(
    formValues.churchBranchId,
  );
  const [memberId, setMemberId] = useState(
    formValues.memberId,
  );
  const [baptismType, setBaptismType] = useState(initialBaptismType);
  const [baptismDate, setBaptismDate] = useState(
    formValues.baptismDate,
  );
  const [officiatedBy, setOfficiatedBy] = useState(
    formValues.officiatedBy,
  );
  const [location, setLocation] = useState(formValues.location);
  const [notes, setNotes] = useState(formValues.notes);
  const [actionState, formAction] = useActionState(
    action,
    initialBaptismActionState,
  );

  const branchMembers = members.filter(
    (member) =>
      member.churchBranchId === branchId &&
      isActiveMember(member) &&
      member.eligibleBaptismTypes.includes(baptismType),
  );

  function handleBranchChange(nextBranchId: string) {
    setBranchId(nextBranchId);

    if (
      memberId &&
      !members.some(
        (member) =>
          member.id === memberId &&
          member.churchBranchId === nextBranchId,
      )
    ) {
      setMemberId("");
    }
  }

  if (actionState.saved) {
    return (
      <FormSection title="Baptism Entry" icon={baptismType === "holy_ghost" ? <Flame /> : <Droplets />} className={compactFormSection}>
        <FeedbackMessage variant="success">{formatBaptismType(baptismType)} baptism recorded successfully.</FeedbackMessage>
        <FormActions className={compactFormActions}>
          <Button variant="outline" asChild>
            <Link restoreContext href="/portal/baptisms" onClick={onReset}>Back to Baptism Records</Link>
          </Button>
          <Button type="button" onClick={onReset}>Record Another Baptism</Button>
        </FormActions>
      </FormSection>
    );
  }

  return (
    <form action={formAction} className="min-w-0">
      <WorkingContextField fallback="/portal/baptisms" />


      <FormSection
        title={values ? "Baptism Details" : "Baptism Entry"}
        icon={baptismType === "holy_ghost" ? <Flame /> : <Droplets />}
        className={compactFormSection}
      >
        <div className={compactFormGrid}>
          <FormField
            label="Church Branch"
            htmlFor="baptism-branch"
            required
            className="sm:col-span-2"
          >
            {values && <input type="hidden" name="church_branch_id" value={branchId} />}
            <Select
              id="baptism-branch"
              name="church_branch_id"
              value={branchId}
              onChange={(event) =>
                handleBranchChange(event.target.value)
              }
              required
              disabled={Boolean(values) || branches.length === 0}
            >
              <option value="" disabled>
                Select a church branch
              </option>

              {branches.map((branch) => (
                <option key={branch.id} value={branch.id}>
                  {branch.name}
                </option>
              ))}
            </Select>
          </FormField>

          <FormField
            label="Baptism Type"
            htmlFor="baptism-type"
            required
          >
            {values || allowedBaptismTypes.length === 1 ? (
              <>
                <input
                  type="hidden"
                  name="baptism_type"
                  value={baptismType}
                />
                <div
                  id="baptism-type"
                  className="flex h-9 items-center rounded-2xl border border-slate-300 bg-slate-50 px-3 text-sm text-slate-700 sm:h-11 md:h-9"
                >
                  {formatBaptismType(baptismType)}
                </div>
              </>
            ) : (
              <Select
                id="baptism-type"
                name="baptism_type"
                value={baptismType}
                onChange={(event) => {
                  const nextType = event.target.value as BaptismType;
                  setBaptismType(nextType);
                  if (!members.some(member => member.id === memberId && member.eligibleBaptismTypes.includes(nextType))) {
                    setMemberId("");
                  }
                }}
                required
                disabled={allowedBaptismTypes.length === 0}
              >
                {allowedBaptismTypes.map((type) => (
                  <option key={type} value={type}>
                    {formatBaptismType(type)}
                  </option>
                ))}
              </Select>
            )}
          </FormField>

          <FormField
            label="Member"
            htmlFor="baptism-member"
            required
            className="sm:col-span-2"
          >
            {values ? <>
              <input type="hidden" name="member_id" value={formValues.memberId} />
              <Input id="baptism-member" value={existingMemberName ?? "Unknown member"} readOnly disabled />
            </> : (
              <MemberAutocomplete key={`${branchId}:${baptismType}`} id="baptism-member" members={branchMembers}
                value={memberId} onChange={setMemberId} branchId={branchId} showContext={false}
                resultsMessage="No eligible members match your search." />
            )}
          </FormField>

          <FormField
            label="Baptism Date"
            htmlFor="baptism-date"
          >
            <Input
              id="baptism-date"
              name="baptism_date"
              type="date"
              value={baptismDate}
              onChange={(event) =>
                setBaptismDate(event.target.value)
              }
            />
          </FormField>

          <FormField
            label="Officiated By"
            htmlFor="baptism-officiated-by"
          >
            <Input
              id="baptism-officiated-by"
              name="officiated_by"
              type="text"
              maxLength={200}
              value={officiatedBy}
              onChange={(event) =>
                setOfficiatedBy(event.target.value)
              }
              placeholder="e.g. Pastor Juan Dela Cruz"
            />
          </FormField>

          <FormField
            label="Location"
            htmlFor="baptism-location"
          >
            <Input
              id="baptism-location"
              name="location"
              type="text"
              maxLength={200}
              value={location}
              onChange={(event) => setLocation(event.target.value)}
              placeholder="e.g. UPC Main Sanctuary"
            />
          </FormField>

          <FormField
            label="Notes"
            htmlFor="baptism-notes"
            className="sm:col-span-2"
          >
            <Textarea
              id="baptism-notes"
              name="notes"
              rows={3}
              maxLength={2000}
              value={notes}
              onChange={(event) => setNotes(event.target.value)}
              placeholder="Add any helpful notes..."
            />
          </FormField>
        </div>

      {actionState.error && (
        <FeedbackMessage>
          <p className="font-semibold">Unable to save baptism record</p>
          <p className="mt-1">{actionState.error}</p>
        </FeedbackMessage>
      )}

        <FormActions className={compactFormActions}>
          <Button variant="outline" asChild>
            <Link restoreContext href="/portal/baptisms" onClick={onReset}>Cancel</Link>
          </Button>

          <BaptismSubmitButton label={submitLabel} />
        </FormActions>
      </FormSection>
    </form>
  );
}

function BaptismSubmitButton({
  label,
}: {
  label: string;
}) {
  const { pending } = useFormStatus();

  return (
    <Button type="submit" loading={pending} disabled={pending}>
      {pending ? "Saving..." : label}
    </Button>
  );
}
