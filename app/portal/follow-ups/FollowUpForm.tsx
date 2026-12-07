"use client";
import { FeedbackMessage } from "@/components/ui/feedback-message";


import Link from "@/components/ui/intent-link";
import { WorkingContextField } from "@/components/ui/working-context-field";
import MemberAutocomplete from "../contributions/MemberAutocomplete";
import { useActionState, useLayoutEffect, useState } from "react";
import { ClipboardPen } from "lucide-react";
import { Button } from "@/components/ui/button";
import { buttonVariants } from "@/components/ui/button-variants";
import { compactFormActions, compactFormGrid, compactFormSection } from "@/components/ui/compact-form-styles";
import { FormActions } from "@/components/ui/form-actions";
import { FormField } from "@/components/ui/form-field";
import { FormSection } from "@/components/ui/form-section";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { FOLLOW_UP_METHODS, FOLLOW_UP_OUTCOMES, METHOD_LABELS, OUTCOME_LABELS,
  type FollowUpAction, type FollowUpBranch, type FollowUpMember, type FollowUpValues } from "./types";

type FollowUpFormProps = {
  branches: FollowUpBranch[]; members: FollowUpMember[];
  initialValues: FollowUpValues; action: FollowUpAction; immutable?: boolean;
  cancelHref: string; caseId?: string;
};

export default function FollowUpForm(props: FollowUpFormProps) {
  const [session, setSession] = useState(0);
  // Cache Components hides routes while preserving form and autocomplete state.
  useLayoutEffect(() => {
    if (props.immutable) return;
    return () => setSession(current => current + 1);
  }, [props.immutable]);
  return <FollowUpFormFields key={session} {...props} />;
}

function FollowUpFormFields({ branches, members, initialValues, action, immutable = false, cancelHref, caseId }: FollowUpFormProps) {
  const [values, setValues] = useState(initialValues);
  const [caseAction, setCaseAction] = useState("");
  const [state, formAction, pending] = useActionState(action, { error: null });
  function field<K extends keyof FollowUpValues>(key: K, value: FollowUpValues[K]) { setValues((current) => ({ ...current, [key]: value })); }
  const branchMembers = members.filter((member) => member.branchId === values.branchId);

  return (
    <form action={formAction}>
      <WorkingContextField fallback={cancelHref} />
      <FormSection title="Follow-up Details" icon={<ClipboardPen />} className={compactFormSection}>
        {state.error && <FeedbackMessage>{state.error}</FeedbackMessage>}
        <fieldset disabled={pending} className={compactFormGrid}>
          {immutable ? (
            <>
              <input type="hidden" name="church_branch_id" value={values.branchId} />
              <input type="hidden" name="member_id" value={values.memberId} />
              <FormField label="Branch" htmlFor="follow-up-branch"><Input id="follow-up-branch" readOnly value={branches.find((b) => b.id === values.branchId)?.name ?? "Historical branch"} /></FormField>
              <FormField label="Member" htmlFor="follow-up-member" description="Historical member and branch cannot be changed, including after a transfer.">
                <Input id="follow-up-member" readOnly value={members.find((m) => m.id === values.memberId)?.name ?? "Historical member"} />
              </FormField>
            </>
          ) : (
            <>
              <FormField label="Branch" htmlFor="follow-up-branch" required>
                {caseId && <input type="hidden" name="church_branch_id" value={values.branchId} />}
                <Select id="follow-up-branch" name={caseId ? undefined : "church_branch_id"} disabled={Boolean(caseId)} required value={values.branchId} onChange={(event) => setValues((current) => ({ ...current, branchId: event.target.value, memberId: "" }))}>
                  <option value="" disabled>Select a branch</option>
                  {branches.map((branch) => <option key={branch.id} value={branch.id}>{branch.name}</option>)}
                </Select>
              </FormField>
              <FormField label="Member" htmlFor="follow-up-member" required>
                {caseId ? <><input type="hidden" name="member_id" value={values.memberId} /><Input id="follow-up-member" readOnly value={branchMembers.find(member => member.id === values.memberId)?.name ?? ""} /></> : <MemberAutocomplete key={values.branchId} id="follow-up-member"
                  members={branchMembers.map(member => ({ id: member.id,
                    fullName: `${member.name}${member.isArchived ? " (Archived)" : ""}`,
                    churchBranchId: member.branchId ?? "", isArchived: member.isArchived }))}
                  value={values.memberId} onChange={memberId => field("memberId", memberId)}
                  branchId={values.branchId} showContext={false} />}
              </FormField>
            </>
          )}
          <FormField label="Follow-up Date" htmlFor="follow-up-date" required>
            <Input id="follow-up-date" name="follow_up_date" type="date" required value={values.followUpDate} onChange={(event) => field("followUpDate", event.target.value)} />
          </FormField>
          <FormField label="Method" htmlFor="follow-up-method" required>
            <Select id="follow-up-method" name="method" value={values.method} onChange={(event) => field("method", event.target.value as FollowUpValues["method"])}>
              {FOLLOW_UP_METHODS.map((method) => <option key={method} value={method}>{METHOD_LABELS[method]}</option>)}
            </Select>
          </FormField>
          <FormField label="Outcome" htmlFor="follow-up-outcome" required>
            <Select id="follow-up-outcome" name="outcome" value={values.outcome} onChange={(event) => field("outcome", event.target.value as FollowUpValues["outcome"])}>
              {FOLLOW_UP_OUTCOMES.map((outcome) => <option key={outcome} value={outcome}>{OUTCOME_LABELS[outcome]}</option>)}
            </Select>
          </FormField>
          <FormField label="Followed Up By" htmlFor="follow-up-performer">
            <Input id="follow-up-performer" name="followed_up_by" maxLength={120} placeholder={immutable ? "Original recorder" : "Your name"} value={values.followedUpBy} onChange={(event) => field("followedUpBy", event.target.value)} />
          </FormField>
          {!immutable && <>
            {caseId && <input type="hidden" name="case_id" value={caseId} />}
            <FormField label="Next Action" htmlFor="case-action" required>
              <Select id="case-action" name="case_action" required value={caseAction} onChange={event => setCaseAction(event.target.value)}>
                <option value="" disabled>Choose a next action</option>
                <option value="schedule">Schedule next follow-up</option>
                <option value="resolve">Resolve case</option>
                <option value="history">Log contact only</option>
              </Select>
            </FormField>
          </>}
          {immutable && caseId && <input type="hidden" name="next_follow_up_date" value={values.nextFollowUpDate} />}
          {((immutable && !caseId) || caseAction === "schedule") && <FormField label="Next Follow-up Date" htmlFor="follow-up-next" required={!immutable}>
            <Input id="follow-up-next" name="next_follow_up_date" type="date" required={!immutable} min={values.followUpDate || undefined} value={values.nextFollowUpDate} onChange={(event) => field("nextFollowUpDate", event.target.value)} />
          </FormField>}
          <FormField label="Notes" htmlFor="follow-up-notes" className="sm:col-span-2">
            <Textarea id="follow-up-notes" name="notes" rows={3} maxLength={5000} value={values.notes} onChange={(event) => field("notes", event.target.value)} />
          </FormField>
        </fieldset>
        <FormActions className={compactFormActions}>
          <Link restoreContext href={cancelHref} className={buttonVariants({ variant: "outline" })}>Cancel</Link>
          <Button type="submit" disabled={pending || !values.memberId}>{pending ? "Saving…" : immutable ? "Save Changes" : "Record Follow-up"}</Button>
        </FormActions>
      </FormSection>
    </form>
  );
}
