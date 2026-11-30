BEGIN;

-- Backfill and install the triggers under the same write lock.
LOCK TABLE public.attendance_records, public.services IN SHARE ROW EXCLUSIVE MODE;
ALTER TABLE public.services
  ADD COLUMN present_count integer CHECK (present_count >= 0),
  ADD COLUMN excused_count integer CHECK (excused_count >= 0),
  ADD COLUMN absent_count integer CHECK (absent_count >= 0);

WITH counts AS (
  SELECT s.id,
    count(*) FILTER (WHERE a.attendance_status = 'present') AS present,
    count(*) FILTER (WHERE a.attendance_status = 'excused') AS excused,
    count(*) FILTER (WHERE a.attendance_status = 'absent') AS absent
  FROM public.services s LEFT JOIN public.attendance_records a ON a.service_id = s.id
  WHERE s.status = 'completed'
  GROUP BY s.id
)
UPDATE public.services s SET present_count = c.present, excused_count = c.excused, absent_count = c.absent
FROM counts c WHERE s.id = c.id;

CREATE FUNCTION public.snapshot_completed_service_counts() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
BEGIN
  IF NEW.status <> 'completed' THEN
    NEW.present_count := NULL;
    NEW.excused_count := NULL;
    NEW.absent_count := NULL;
  ELSIF TG_OP = 'INSERT' THEN
    NEW.present_count := 0;
    NEW.excused_count := 0;
    NEW.absent_count := 0;
  ELSIF OLD.status <> 'completed' THEN
    SELECT count(*) FILTER (WHERE attendance_status = 'present'),
           count(*) FILTER (WHERE attendance_status = 'excused'),
           count(*) FILTER (WHERE attendance_status = 'absent')
    INTO NEW.present_count, NEW.excused_count, NEW.absent_count
    FROM public.attendance_records WHERE service_id = NEW.id;
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER snapshot_completed_service_counts
BEFORE INSERT OR UPDATE OF status ON public.services
FOR EACH ROW EXECUTE FUNCTION public.snapshot_completed_service_counts();

-- A delete must also serialize with service completion. Inserts and updates
-- already take this lock through guard_attendance_finalization.
CREATE FUNCTION public.lock_service_for_attendance_delete() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
BEGIN
  PERFORM id FROM public.services WHERE id = OLD.service_id FOR NO KEY UPDATE;
  RETURN OLD;
END;
$$;

CREATE TRIGGER lock_service_for_attendance_delete
BEFORE DELETE ON public.attendance_records
FOR EACH ROW EXECUTE FUNCTION public.lock_service_for_attendance_delete();

-- Historical imports lock the completed service before writing. Use atomic
-- deltas so an import does not rescan the service for each imported row.
CREATE FUNCTION public.adjust_completed_service_counts() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE
  target uuid;
  previous_status text;
  next_status text;
BEGIN
  IF TG_OP <> 'INSERT' THEN
    target := OLD.service_id;
    previous_status := OLD.attendance_status;
  END IF;
  IF TG_OP <> 'DELETE' THEN
    target := NEW.service_id;
    next_status := NEW.attendance_status;
  END IF;
  IF previous_status IS DISTINCT FROM next_status THEN
    UPDATE public.services
    SET present_count = present_count + (CASE WHEN next_status = 'present' THEN 1 ELSE 0 END) - (CASE WHEN previous_status = 'present' THEN 1 ELSE 0 END),
        excused_count = excused_count + (CASE WHEN next_status = 'excused' THEN 1 ELSE 0 END) - (CASE WHEN previous_status = 'excused' THEN 1 ELSE 0 END),
        absent_count = absent_count + (CASE WHEN next_status = 'absent' THEN 1 ELSE 0 END) - (CASE WHEN previous_status = 'absent' THEN 1 ELSE 0 END)
    WHERE id = target AND status = 'completed';
  END IF;
  RETURN NULL;
END;
$$;

CREATE TRIGGER adjust_completed_service_counts
AFTER INSERT OR UPDATE OF attendance_status OR DELETE ON public.attendance_records
FOR EACH ROW EXECUTE FUNCTION public.adjust_completed_service_counts();

ALTER TABLE public.services ADD CONSTRAINT completed_service_counts_present CHECK (
  status <> 'completed' OR (present_count IS NOT NULL AND excused_count IS NOT NULL AND absent_count IS NOT NULL)
);

REVOKE ALL ON FUNCTION public.snapshot_completed_service_counts(), public.lock_service_for_attendance_delete(),
  public.adjust_completed_service_counts() FROM PUBLIC, anon, authenticated, service_role;

COMMIT;
