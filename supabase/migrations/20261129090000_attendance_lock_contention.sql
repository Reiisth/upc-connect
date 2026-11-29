BEGIN;

-- A check-in only reads the parent Service. Shared locks allow independent
-- check-ins to proceed together, while completion/cancellation still waits for
-- every in-flight check-in before changing Service state.
CREATE OR REPLACE FUNCTION public.guard_attendance_finalization() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public,pg_temp AS $$
DECLARE s public.services%ROWTYPE; m public.members%ROWTYPE; historical boolean:=false;
BEGIN
 IF TG_OP='UPDATE' AND (NEW.service_id<>OLD.service_id OR NEW.member_id<>OLD.member_id) THEN RAISE EXCEPTION 'Attendance identity cannot be changed.'; END IF;
 SELECT * INTO s FROM public.services WHERE id=NEW.service_id FOR SHARE;
 SELECT EXISTS(SELECT 1 FROM public.historical_import_batches b
   WHERE b.id::text=current_setting('upc.historical_import_batch',true) AND b.status='committing'
   AND b.kind='attendance' AND b.branch_id=s.church_branch_id AND b.actor_id=NEW.recorded_by)
 INTO historical;
 IF current_setting('role',true) IN ('service_role','authenticated','anon') AND NOT historical THEN
  IF s.id IS NULL OR s.status IN ('completed','cancelled') OR
     (s.service_date+coalesce(s.start_time,'00:00'::time)) AT TIME ZONE 'Asia/Manila'>clock_timestamp() THEN
   RAISE EXCEPTION 'Attendance is allowed only while a Service is ongoing.';
  END IF;
  IF TG_OP='INSERT' THEN
   SELECT * INTO m FROM public.members WHERE id=NEW.member_id FOR SHARE;
   IF m.id IS NULL OR m.is_archived OR m.member_status IS NULL OR m.member_status NOT IN ('active','inactive') THEN
    RAISE EXCEPTION 'New attendance requires a non-archived Active or Inactive Member.';
   END IF;
  END IF;
 END IF;
 RETURN NEW;
END; $$;
REVOKE ALL ON FUNCTION public.guard_attendance_finalization() FROM PUBLIC,anon,authenticated,service_role;

COMMIT;
