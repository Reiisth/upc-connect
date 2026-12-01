"use client";
import { FeedbackMessage } from "@/components/ui/feedback-message";


import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { useFormStatus } from "react-dom";
import { unstable_rethrow, useRouter } from "next/navigation";
import { finishMemberConnection, type MemberConnectionResult } from "@/lib/member-connection";
import { Link2, Mail, Plus, UsersRound, X } from "lucide-react";
import MemberAutocomplete from "../../contributions/MemberAutocomplete";
import { Button } from "@/components/ui/button";
import { FormActions } from "@/components/ui/form-actions";
import { FormField } from "@/components/ui/form-field";
import { FormSection } from "@/components/ui/form-section";
import { connectionGrid, connectionCard, memberProfilesDescription } from "./layout-styles";
import { AccountEmailSearch } from "./AccountEmailSearch";
import styles from "./connection-line.module.css";

type Member = {
  id: string;
  first_name: string;
  middle_name: string | null;
  last_name: string;
  account_status: string;
};

type InviteMembersFormProps = {
  members: Member[];
  existingEmails: string[];
  loadConnectedMembers: (email: string) => Promise<string[] | null>;
  defaultEmail: string;
  defaultMemberId?: string;
  action: (formData: FormData) => Promise<MemberConnectionResult>;
};

export default function InviteMembersForm(props: InviteMembersFormProps) {
  const [session, setSession] = useState(0);
  useLayoutEffect(() => () => setSession(value => value + 1), []);
  return <InviteMembersFormSession key={session} {...props} />;
}

function InviteMembersFormSession({ action, ...props }: InviteMembersFormProps) {
  const router = useRouter();
  const [error, setError] = useState("");
  const [completed, setCompleted] = useState(false);
  const finishAnimation = useRef<(() => void) | null>(null);
  const onAnimationComplete = useCallback(() => finishAnimation.current?.(), []);
  async function connect(formData: FormData) {
    setError("");
    const animation = new Promise<void>(resolve => { finishAnimation.current = resolve; });
    try {
      const result = await finishMemberConnection(() => action(formData), animation);
      if (result.error) setError(result.error);
      else if (result.redirectTo) {
        setCompleted(true);
        router.push(result.redirectTo);
      }
    } catch (error) {
      unstable_rethrow(error);
      setError("Unable to connect these members. Check the account email and member selections, then try again.");
    } finally {
      finishAnimation.current = null;
    }
  }
  return <form action={connect} className="space-y-5">
    <ConnectionFields {...props} error={error} completed={completed} onAnimationComplete={onAnimationComplete} />
  </form>;
}

function ConnectionFields({ members, existingEmails, loadConnectedMembers, defaultEmail, defaultMemberId, error, completed, onAnimationComplete }: Omit<InviteMembersFormProps, "action"> & { error: string; completed: boolean; onAnimationComplete: () => void }) {
  const { pending: submitting } = useFormStatus();
  const pending = submitting || completed;
  useEffect(() => {
    if (submitting && window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      const frame = requestAnimationFrame(onAnimationComplete);
      return () => cancelAnimationFrame(frame);
    }
  }, [submitting, onAnimationComplete]);
  const prefilledMember = members.find(member => member.id === defaultMemberId);
  const [email, setEmail] = useState(defaultEmail);
  const [connections, setConnections] = useState<{ email: string; names: string[] | null } | null>(null);
  const normalizedEmail = email.trim().toLowerCase();
  const existingEmail = existingEmails.find(value => value.toLowerCase() === normalizedEmail);
  useEffect(() => {
    if (!existingEmail || pending) return;
    let active = true;
    loadConnectedMembers(existingEmail).then(
      names => { if (active) setConnections({ email: existingEmail, names }); },
      () => { if (active) setConnections({ email: existingEmail, names: null }); },
    );
    return () => { active = false; };
  }, [existingEmail, loadConnectedMembers, pending]);
  const [rows, setRows] = useState([{ key: 0, memberId: prefilledMember?.id ?? "" }]);
  const nextKey = useRef(1);
  const hasEmail = Boolean(email.trim());
  const options = members.map(member => ({
    id: member.id,
    fullName: [member.first_name, member.middle_name, member.last_name].filter(Boolean).join(" "),
    churchBranchId: "",
    isArchived: false,
  }));
  const ready = hasEmail && rows.every(row => Boolean(row.memberId));

  return <>
    <div className={`${styles.connection} ${connectionGrid}`} data-connecting={pending}>
      <FormSection className={`${styles.card} relative z-10 ${connectionCard}`} title="Account" icon={<Mail />}>
        <FormField label="Account email" htmlFor="connection-email" required>
          <AccountEmailSearch emails={existingEmails} value={email} onChange={setEmail} disabled={pending} />
        </FormField>
        {existingEmail && <div className="space-y-2 border-t border-slate-200 pt-3">
          <h3 className="text-sm font-semibold text-[#203264]">Connected members</h3>
          {connections?.email !== existingEmail ? <p role="status" className="text-sm text-slate-500">Loading connected members…</p> :
            connections.names === null ? <p role="status" className="text-sm text-slate-500">Connected members are unavailable.</p> :
            connections.names.length ? <ul className="space-y-1 text-sm text-slate-700">{connections.names.map((name, index) => <li key={`${name}:${index}`} className="break-words">{name}</li>)}</ul> :
            <p role="status" className="text-sm text-slate-500">No connected members in your branch access.</p>}
        </div>}
      </FormSection>

      <div className={styles.connector} data-connecting={pending} aria-hidden="true">
        <span className={styles.track} />
        <span className={`${styles.light} ${styles.fromAccount}`} />
        <span className={`${styles.light} ${styles.fromMembers}`} />
        <span className={styles.middle} onAnimationEnd={event => { if (event.target === event.currentTarget) onAnimationComplete(); }}>
          <Link2 className="h-4 w-4" aria-hidden="true" />
        </span>
      </div>

      <FormSection className={`${styles.card} ${connectionCard}`} title="Member Profiles" icon={<UsersRound />}
        description={memberProfilesDescription}>
        {!members.length ? <p role="status" className="text-sm text-slate-500">No unconnected members are available in your accessible branches.</p> : <>
          <div className="space-y-4">
            {rows.map((row, index) => {
              const disabled = pending || (!hasEmail && !(row.key === 0 && prefilledMember));
              const available = options.filter(option => option.id === row.memberId || !rows.some(other => other.memberId === option.id));
              return <div key={row.key} className="flex items-start gap-2">
                <FormField label={`Member ${index + 1}`} htmlFor={`connection-member-${row.key}`} required className="min-w-0 flex-1"
                  description={!hasEmail && row.key === 0 && !prefilledMember ? "Enter an account email to search members." : undefined}>
                  <MemberAutocomplete id={`connection-member-${row.key}`} members={available} value={row.memberId}
                    name="member_ids" disabled={disabled} showContext={false}
                    trailingAction={rows.length > 1 && <Button type="button" variant="ghost" size="icon" className="!size-6 !min-h-0 !min-w-0 !rounded-full !p-0"
                      disabled={pending} aria-label={`Remove member ${index + 1}`} title="Remove member"
                      onClick={() => setRows(current => current.filter(item => item.key !== row.key))}><X aria-hidden="true" className="!size-3.5" /></Button>}
                    onChange={memberId => setRows(current => current.map(item => item.key === row.key ? { ...item, memberId } : item))} />
                </FormField>
              </div>;
            })}
          </div>
          <Button type="button" variant="outline" size="sm" disabled={pending || !hasEmail || rows.length >= members.length}
            onClick={() => { const key = nextKey.current++; setRows(current => [...current, { key, memberId: "" }]); }}>
            <Plus />Add member
          </Button>
        </>}
      </FormSection>
    </div>
    {error && !pending && <FeedbackMessage>{error}</FeedbackMessage>}
    <FormActions>
      <Button type="submit" disabled={!ready || !members.length || pending} loading={pending} pendingLabel="Connecting members...">
        <Link2 />Connect Members
      </Button>
    </FormActions>
  </>;
}
