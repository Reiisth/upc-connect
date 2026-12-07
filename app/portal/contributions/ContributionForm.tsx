"use client";
import { FeedbackMessage } from "@/components/ui/feedback-message";


import MemberAutocomplete from "./MemberAutocomplete";
import Link from "@/components/ui/intent-link";
import { WorkingContextField } from "@/components/ui/working-context-field";
import { useActionState, useEffect, useState } from "react";
import { useFormStatus } from "react-dom";
import { HandCoins } from "lucide-react";

import { Button } from "@/components/ui/button";
import { compactFormActions, compactFormGrid, compactFormSection } from "@/components/ui/compact-form-styles";
import { FormActions } from "@/components/ui/form-actions";
import { FormField } from "@/components/ui/form-field";
import { FormSection } from "@/components/ui/form-section";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";

import {
  CONTRIBUTION_TYPES,
  CONTRIBUTOR_TYPES,
  type ContributorType,
  formatContributionType,
  formatPaymentMethod,
  PAYMENT_METHODS,
  type ContributionBranch,
  initialContributionActionState,
  type ContributionAction,
  type ContributionFormValues,
  type ContributionMemberOption,
  type ContributionServiceOption,
} from "./types";

type ContributionFormProps = {
  branches: ContributionBranch[];
  members: ContributionMemberOption[];
  services: ContributionServiceOption[];
  action: ContributionAction;
  submitLabel: string;
  values?: ContributionFormValues;
  recordingContext?: { branchId: string | null };
  serviceContext?: { branchId: string; returnHref: string };
};

const defaultValues: ContributionFormValues = {
  contributorType: "anonymous",
  visitorName: null,
  memberId: null,
  serviceId: null,
  churchBranchId: "",
  contributionType: "tithe",
  amount: "",
  contributionDate: "",
  paymentMethod: "cash",
  notes: null,
};

export function ContributionForm({
  branches,
  members,
  services,
  action,
  submitLabel,
  values,
  serviceContext,
  recordingContext,
}: ContributionFormProps) {
  const fixedBranchId = serviceContext?.branchId ?? recordingContext?.branchId;
  const formValues = values ?? { ...defaultValues, churchBranchId: fixedBranchId ?? "" };
  const [branchId, setBranchId] = useState(
    formValues.churchBranchId,
  );
  const [contributorType, setContributorType] = useState<ContributorType>(formValues.contributorType);
  const [visitorName, setVisitorName] = useState(formValues.visitorName ?? "");
  const [memberId, setMemberId] = useState(
    formValues.memberId ?? "",
  );
  const [serviceId, setServiceId] = useState(
    formValues.serviceId ?? "",
  );
  const [contributionType, setContributionType] = useState(
    formValues.contributionType,
  );
  const [paymentMethod, setPaymentMethod] = useState(
    formValues.paymentMethod,
  );
  const [amount, setAmount] = useState(formValues.amount);
  const [contributionDate, setContributionDate] = useState(
    formValues.contributionDate,
  );
  const [notes, setNotes] = useState(formValues.notes ?? "");
  const [entry, setEntry] = useState(0);
  const [showSaved, setShowSaved] = useState(false);
  const [actionState, formAction] = useActionState(
    async (previousState: Parameters<ContributionAction>[0], formData: FormData) => {
      const result = await action(previousState, formData);
      if ((serviceContext || recordingContext) && result.saved) {
        setAmount("");
        setMemberId("");
        setVisitorName("");
        setNotes("");
        setEntry(previous => previous + 1);
        setShowSaved(true);
      }
      return result;
    },
    initialContributionActionState,
  );
  useEffect(() => {
    if (!showSaved) return;
    const timer = window.setTimeout(() => setShowSaved(false), 3500);
    return () => window.clearTimeout(timer);
  }, [entry, showSaved]);

  const existingMemberId = formValues.memberId;
  const existingServiceId = formValues.serviceId;

  const branchMembers = members.filter(
    (member) =>
      member.id === existingMemberId ||
      !member.isArchived,
  );
  const branchServices = services.filter(
    (service) =>
      service.id === existingServiceId ||
      service.churchBranchId === branchId && service.status !== "cancelled",
  );
  const existingCancelledService = services.find(
    (service) =>
      service.id === existingServiceId &&
      service.status === "cancelled",
  );

  function handleBranchChange(nextBranchId: string) {
    setBranchId(nextBranchId);

    if (
      serviceId &&
      !services.some(
        (service) =>
          service.id === serviceId &&
          service.churchBranchId === nextBranchId,
      )
    ) {
      setServiceId("");
    }
  }

  return (
    <form action={formAction} className="min-w-0">
      {!serviceContext && <WorkingContextField fallback="/portal/contributions" />}

      <FormSection
        title={values ? "Contribution Details" : "Contribution Entry"}
        icon={<HandCoins />}
        className={compactFormSection}
      >
        {actionState.error && (
          <FeedbackMessage>
            <p className="font-semibold">Unable to save contribution</p>
            <p className="mt-1">{actionState.error}</p>
          </FeedbackMessage>
        )}
        <div className={compactFormGrid}>
          {!fixedBranchId && <FormField
            label="Church Branch"
            htmlFor="contribution-branch"
            required
            className="sm:col-span-2"
            description={values ? "Contribution branch cannot be changed after creation." : undefined}
          >
            {values && <input type="hidden" name="church_branch_id" value={branchId} />}
            <Select
              id="contribution-branch"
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
          </FormField>}

          <FormField label="Contributor Type" htmlFor="contributor-type" required>
            <Select id="contributor-type" name="contributor_type" value={contributorType}
              onChange={event => { setContributorType(event.target.value as ContributorType); setMemberId(""); setVisitorName(""); }} required>
              {CONTRIBUTOR_TYPES.map(type => <option key={type} value={type}>{formatContributionType(type)}</option>)}
            </Select>
          </FormField>
          {contributorType === "member" && <FormField label="Member" htmlFor="contribution-member" required>
            <MemberAutocomplete key={entry} members={branchMembers} value={memberId} onChange={setMemberId} branchId={branchId}/>
          </FormField>}
          {contributorType === "visitor" && <FormField label="Visitor Name" htmlFor="visitor-name" required>
            <Input id="visitor-name" name="visitor_name" value={visitorName} onChange={event => setVisitorName(event.target.value)} maxLength={160} required />
          </FormField>}


          {!serviceContext && <FormField
            label="Service"
            htmlFor="contribution-service"

          >
            {existingCancelledService && (
              <p className="mb-2 text-xs text-amber-700">
                This contribution retains a historical link to a cancelled
                service. You may leave it unchanged or select another service.
              </p>
            )}

            <Select
              id="contribution-service"
              name="service_id"
              value={serviceId}
              onChange={(event) => setServiceId(event.target.value)}
              disabled={!branchId || branchServices.length === 0}
            >
              <option value="">No service linked</option>

              {branchServices.map((service) => (
                <option key={service.id} value={service.id}>
                  {service.name} — {formatServiceDate(service.serviceDate)}
                </option>
              ))}
            </Select>
          </FormField>}

          <FormField
            label="Contribution Type"
            htmlFor="contribution-type"
            required
          >
            <Select
              id="contribution-type"
              name="contribution_type"
              value={contributionType}
              onChange={(event) =>
                setContributionType(
                  event.target.value as ContributionFormValues["contributionType"],
                )
              }
              required
            >
              {CONTRIBUTION_TYPES.map((type) => (
                <option key={type} value={type}>
                  {formatContributionType(type)}
                </option>
              ))}
            </Select>
          </FormField>

          <FormField
            label="Payment Method"
            htmlFor="contribution-payment-method"
            required
          >
            <Select
              id="contribution-payment-method"
              name="payment_method"
              value={paymentMethod}
              onChange={(event) =>
                setPaymentMethod(
                  event.target.value as ContributionFormValues["paymentMethod"],
                )
              }
              required
            >
              {PAYMENT_METHODS.map((method) => (
                <option key={method} value={method}>
                  {formatPaymentMethod(method)}
                </option>
              ))}
            </Select>
          </FormField>

          <FormField
            label="Amount (PHP)"
            htmlFor="contribution-amount"
            required

          >
            <Input
              id="contribution-amount"
              name="amount"
              type="number"
              min="0.01"
              step="0.01"
              inputMode="decimal"
              required
              value={amount}
              onChange={(event) => setAmount(event.target.value)}
              placeholder="0.00"
              className="tabular-nums"
            />
          </FormField>

          {!serviceContext && <FormField
            label="Contribution Date"
            htmlFor="contribution-date"
            required
          >
            <Input
              id="contribution-date"
              name="contribution_date"
              type="date"
              required
              value={contributionDate}
              onChange={(event) =>
                setContributionDate(event.target.value)
              }
            />
          </FormField>}

          <FormField
            label="Notes"
            htmlFor="contribution-notes"
            className="sm:col-span-2"

          >
            <Textarea
              id="contribution-notes"
              name="notes"
              rows={3}
              maxLength={2000}
              value={notes}
              onChange={(event) => setNotes(event.target.value)}
              placeholder="Add any helpful notes..."
            />
          </FormField>
        </div>

        {actionState.saved && showSaved && <FeedbackMessage variant="success">Contribution saved.</FeedbackMessage>}
        <FormActions className={compactFormActions}>
          <Button variant="outline" asChild>
            <Link restoreContext={!serviceContext} href={serviceContext?.returnHref ?? "/portal/contributions"}>Cancel</Link>
          </Button>

          <ContributionSubmitButton label={submitLabel} />
        </FormActions>
      </FormSection>
    </form>
  );
}

function ContributionSubmitButton({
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

function formatServiceDate(value: string) {
  const [year, month, day] = value.split("-").map(Number);

  if (!year || !month || !day) return "—";

  return new Date(year, month - 1, day).toLocaleDateString(
    "en-PH",
    {
      month: "short",
      day: "numeric",
      year: "numeric",
    },
  );
}
