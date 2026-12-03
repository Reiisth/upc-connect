BEGIN;

CREATE TABLE public.member_follow_up_cases (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  member_id uuid NOT NULL REFERENCES public.members(id) ON DELETE CASCADE,
  church_branch_id uuid NOT NULL REFERENCES public.church_branches(id),
  opened_at timestamptz NOT NULL DEFAULT now(),
  closed_at timestamptz,
  close_reason text CHECK (close_reason IN ('resolved', 'branch_changed', 'member_archived')),
  next_due_date date,
  latest_contact_date date,
  CHECK (closed_at IS NULL OR next_due_date IS NULL)
);
CREATE UNIQUE INDEX member_follow_up_cases_one_active ON public.member_follow_up_cases(member_id) WHERE closed_at IS NULL;
CREATE INDEX member_follow_up_cases_branch ON public.member_follow_up_cases(church_branch_id, opened_at DESC);

CREATE TABLE public.member_follow_up_signals (
  member_id uuid PRIMARY KEY REFERENCES public.members(id) ON DELETE CASCADE,
  church_branch_id uuid NOT NULL REFERENCES public.church_branches(id),
  flagged boolean NOT NULL
);
ALTER TABLE public.member_follow_up_cases ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.member_follow_up_signals ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.member_follow_up_cases, public.member_follow_up_signals FROM PUBLIC, anon, authenticated, service_role;
GRANT SELECT ON public.member_follow_up_cases TO service_role;

ALTER TABLE public.member_follow_ups
  ADD COLUMN case_id uuid REFERENCES public.member_follow_up_cases(id) ON DELETE SET NULL,
  ADD COLUMN case_action text CHECK (case_action IN ('schedule', 'resolve', 'history'));
CREATE INDEX member_follow_ups_case ON public.member_follow_ups(case_id);

-- Existing records are retained as history. Only a latest, unresolved plan
-- with a date and a current branch can seed an active case.
WITH latest AS (
  SELECT DISTINCT ON (f.member_id) f.*
  FROM public.member_follow_ups f
  ORDER BY f.member_id, f.follow_up_date DESC, f.created_at DESC, f.id DESC
)
INSERT INTO public.member_follow_up_cases (member_id, church_branch_id, opened_at, next_due_date, latest_contact_date)
SELECT l.member_id, l.church_branch_id, l.created_at, l.next_follow_up_date, l.follow_up_date
FROM latest l
JOIN public.members m ON m.id = l.member_id AND m.church_branch_id = l.church_branch_id AND NOT m.is_archived
JOIN public.church_branches b ON b.id = l.church_branch_id AND b.is_active
WHERE l.outcome <> 'resolved' AND l.next_follow_up_date IS NOT NULL;

UPDATE public.member_follow_ups f SET case_id = c.id
FROM public.member_follow_up_cases c
WHERE f.member_id = c.member_id AND f.church_branch_id = c.church_branch_id
AND f.follow_up_date = c.latest_contact_date
AND f.id = (SELECT x.id FROM public.member_follow_ups x WHERE x.member_id = c.member_id
  ORDER BY x.follow_up_date DESC, x.created_at DESC, x.id DESC LIMIT 1);

CREATE FUNCTION public.reconcile_member_follow_up_signals(p_summaries jsonb)
RETURNS void LANGUAGE plpgsql SET search_path = public, pg_temp AS $$
DECLARE candidate record;
BEGIN
  FOR candidate IN
    SELECT m.id, m.church_branch_id,
      coalesce((summary->>'needsFollowUp')::boolean, false) AS flagged
    FROM jsonb_array_elements(p_summaries) AS result(summary)
    JOIN public.members m ON m.id = (summary->>'memberId')::uuid
      AND m.church_branch_id = (summary->>'branchId')::uuid AND NOT m.is_archived
    LEFT JOIN public.member_follow_up_signals s ON s.member_id = m.id
    WHERE (s.member_id IS NOT NULL OR coalesce((summary->>'needsFollowUp')::boolean, false))
      AND (s.flagged IS DISTINCT FROM coalesce((summary->>'needsFollowUp')::boolean, false)
           OR s.church_branch_id IS DISTINCT FROM m.church_branch_id)
    ORDER BY m.id
    FOR UPDATE OF m
  LOOP
    INSERT INTO public.member_follow_up_signals AS s (member_id, church_branch_id, flagged)
    VALUES (candidate.id, candidate.church_branch_id, candidate.flagged)
    ON CONFLICT (member_id) DO UPDATE SET church_branch_id = excluded.church_branch_id, flagged = excluded.flagged
    WHERE (s.church_branch_id, s.flagged) IS DISTINCT FROM (excluded.church_branch_id, excluded.flagged);
    IF FOUND AND candidate.flagged THEN
      INSERT INTO public.member_follow_up_cases (member_id, church_branch_id)
      VALUES (candidate.id, candidate.church_branch_id)
      ON CONFLICT (member_id) WHERE closed_at IS NULL DO NOTHING;
    END IF;
  END LOOP;
END;
$$;

CREATE FUNCTION public.sync_member_follow_up_cases(p_actor_id uuid, p_branch_ids uuid[], p_permission text)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
BEGIN
  IF p_permission IS DISTINCT FROM 'follow_ups.view' THEN RAISE EXCEPTION 'Invalid follow-up permission.'; END IF;
  PERFORM public.assert_member_migration_access(p_actor_id, p_branch_ids, 'follow_ups.view');
  PERFORM public.reconcile_member_follow_up_signals(public.compute_member_monitoring(
    p_branch_ids, (statement_timestamp() AT TIME ZONE 'Asia/Manila')::date
  ));
END;
$$;

CREATE OR REPLACE FUNCTION public.get_branch_member_inactivity(p_actor_id uuid, p_branch_id uuid, p_today date)
RETURNS jsonb LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE summaries jsonb;
DECLARE result jsonb;
BEGIN
  PERFORM public.assert_member_migration_access(p_actor_id, ARRAY[p_branch_id], 'inactivity.view');
  IF NOT EXISTS (SELECT 1 FROM public.church_branches WHERE id = p_branch_id AND is_active) THEN
    RAISE EXCEPTION 'The selected branch does not exist or is inactive.';
  END IF;
  summaries := public.compute_member_monitoring(ARRAY[p_branch_id], p_today);
  IF p_today = (statement_timestamp() AT TIME ZONE 'Asia/Manila')::date THEN
    PERFORM public.reconcile_member_follow_up_signals(summaries);
  END IF;
  SELECT coalesce(jsonb_agg(summary || jsonb_build_object(
    'memberName', coalesce(nullif(btrim(concat_ws(' ', m.first_name, m.middle_name, m.last_name)), ''), 'Unnamed member'),
    'memberLastName', m.last_name, 'memberStatus', m.member_status
  ) ORDER BY m.id), '[]'::jsonb) INTO result
  FROM jsonb_array_elements(summaries) AS rows(summary)
  JOIN public.members m ON m.id = (summary->>'memberId')::uuid;
  RETURN result;
END;
$$;

CREATE FUNCTION public.apply_follow_up_attempt()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE active_case public.member_follow_up_cases%ROWTYPE;
DECLARE member_branch uuid;
DECLARE member_archived boolean;
BEGIN
  IF TG_OP = 'UPDATE' THEN
    IF OLD.case_id IS NOT NULL AND (NEW.member_id, NEW.church_branch_id) IS DISTINCT FROM (OLD.member_id, OLD.church_branch_id) THEN
      RAISE EXCEPTION 'The member and branch of a case contact cannot change.';
    END IF;
    IF (NEW.case_id, NEW.case_action) IS DISTINCT FROM (OLD.case_id, OLD.case_action)
      AND current_setting('role', true) IN ('authenticated', 'anon') THEN
      RAISE EXCEPTION 'Use the follow-up workflow to change a case.';
    END IF;
    RETURN NEW;
  END IF;
  IF NEW.case_action IS NULL AND NEW.case_id IS NULL THEN RETURN NEW; END IF;
  IF current_setting('role', true) IN ('authenticated', 'anon') OR NEW.case_action IS NULL THEN
    RAISE EXCEPTION 'Use the follow-up workflow to change a case.';
  END IF;
  SELECT church_branch_id, is_archived INTO member_branch, member_archived
  FROM public.members WHERE id = NEW.member_id FOR UPDATE;
  IF member_branch IS DISTINCT FROM NEW.church_branch_id OR member_archived THEN
    RAISE EXCEPTION 'The member is no longer eligible for follow-up in this branch.';
  END IF;
  SELECT * INTO active_case FROM public.member_follow_up_cases
  WHERE member_id = NEW.member_id AND closed_at IS NULL;
  IF active_case.id IS NOT NULL AND active_case.church_branch_id <> NEW.church_branch_id THEN
    RAISE EXCEPTION 'The active follow-up case belongs to another branch.';
  END IF;
  IF NEW.case_id IS NOT NULL AND NEW.case_id IS DISTINCT FROM active_case.id THEN
    RAISE EXCEPTION 'The active follow-up case has changed.';
  END IF;
  IF NEW.case_action = 'history' AND active_case.id IS NOT NULL AND NEW.follow_up_date >= coalesce(
    active_case.latest_contact_date, (active_case.opened_at AT TIME ZONE 'Asia/Manila')::date
  ) THEN
    RAISE EXCEPTION 'Schedule the next follow-up or resolve the active case.';
  END IF;
  IF NEW.case_action = 'history' OR NEW.follow_up_date < active_case.latest_contact_date THEN
    NEW.case_id := active_case.id;
    RETURN NEW;
  END IF;
  IF NEW.case_action = 'schedule' AND NEW.next_follow_up_date IS NULL THEN
    RAISE EXCEPTION 'Choose a date for the next follow-up.';
  END IF;
  IF active_case.id IS NULL THEN
    INSERT INTO public.member_follow_up_cases (member_id, church_branch_id)
    VALUES (NEW.member_id, NEW.church_branch_id) RETURNING * INTO active_case;
  END IF;
  NEW.case_id := active_case.id;
  UPDATE public.member_follow_up_cases
  SET latest_contact_date = NEW.follow_up_date,
      next_due_date = CASE WHEN NEW.case_action = 'schedule' THEN NEW.next_follow_up_date END,
      closed_at = CASE WHEN NEW.case_action = 'resolve' THEN now() END,
      close_reason = CASE WHEN NEW.case_action = 'resolve' THEN 'resolved' END
  WHERE id = active_case.id;
  RETURN NEW;
END;
$$;
CREATE TRIGGER apply_follow_up_attempt BEFORE INSERT OR UPDATE OF case_id, case_action, member_id, church_branch_id ON public.member_follow_ups
FOR EACH ROW EXECUTE FUNCTION public.apply_follow_up_attempt();

CREATE FUNCTION public.close_follow_up_case_on_member_change()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
BEGIN
  IF NEW.is_archived OR NEW.church_branch_id IS DISTINCT FROM OLD.church_branch_id THEN
    UPDATE public.member_follow_up_cases SET closed_at = now(), next_due_date = NULL,
      close_reason = CASE WHEN NEW.is_archived THEN 'member_archived' ELSE 'branch_changed' END
    WHERE member_id = NEW.id AND closed_at IS NULL;
    DELETE FROM public.member_follow_up_signals WHERE member_id = NEW.id;
  END IF;
  RETURN NEW;
END;
$$;
CREATE TRIGGER close_follow_up_case_on_member_change AFTER UPDATE OF church_branch_id, is_archived ON public.members
FOR EACH ROW EXECUTE FUNCTION public.close_follow_up_case_on_member_change();

CREATE FUNCTION public.reopen_member_follow_up_case(p_actor_id uuid, p_case_id uuid)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE target public.member_follow_up_cases%ROWTYPE;
BEGIN
  SELECT * INTO target FROM public.member_follow_up_cases WHERE id = p_case_id;
  IF NOT FOUND THEN RAISE EXCEPTION 'Follow-up case unavailable.'; END IF;
  PERFORM public.assert_member_migration_access(p_actor_id, ARRAY[target.church_branch_id], 'follow_ups.update');
  PERFORM 1 FROM public.members m JOIN public.church_branches b ON b.id = m.church_branch_id
  WHERE m.id = target.member_id AND NOT m.is_archived AND b.is_active AND b.id = target.church_branch_id
  FOR UPDATE OF m;
  IF NOT FOUND OR EXISTS (
    SELECT 1 FROM public.member_follow_up_cases c WHERE c.member_id = target.member_id
      AND c.id <> target.id AND (c.closed_at IS NULL OR c.opened_at >= target.opened_at)
  ) THEN RAISE EXCEPTION 'This case cannot be reopened.'; END IF;
  UPDATE public.member_follow_up_cases SET closed_at = NULL, close_reason = NULL, next_due_date = NULL
  WHERE id = target.id AND close_reason = 'resolved';
  IF NOT FOUND THEN RAISE EXCEPTION 'This case cannot be reopened.'; END IF;
END;
$$;

REVOKE ALL ON FUNCTION public.sync_member_follow_up_cases(uuid, uuid[], text), public.apply_follow_up_attempt(),
  public.close_follow_up_case_on_member_change(), public.reopen_member_follow_up_case(uuid, uuid),
  public.reconcile_member_follow_up_signals(jsonb) FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.sync_member_follow_up_cases(uuid, uuid[], text), public.reopen_member_follow_up_case(uuid, uuid) TO service_role;
COMMIT;
