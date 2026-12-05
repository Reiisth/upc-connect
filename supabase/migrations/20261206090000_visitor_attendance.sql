BEGIN;

CREATE TABLE public.visitor_attendance (
  id uuid PRIMARY KEY,
  service_id uuid NOT NULL REFERENCES public.services(id) ON DELETE CASCADE,
  visitor_name text NOT NULL CHECK (visitor_name = btrim(visitor_name) AND char_length(visitor_name) BETWEEN 1 AND 160),
  check_in_time timestamptz NOT NULL DEFAULT now(),
  recorded_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL
);
CREATE INDEX visitor_attendance_service_idx ON public.visitor_attendance(service_id, check_in_time DESC, id);
ALTER TABLE public.visitor_attendance ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.visitor_attendance FROM PUBLIC, anon, authenticated, service_role;
GRANT SELECT ON public.visitor_attendance TO service_role;

CREATE FUNCTION public.record_visitor_attendance(
  p_service_id uuid, p_actor_id uuid, p_request_id uuid, p_visitor_name text, p_check_in_time timestamptz
) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE service public.services%ROWTYPE;
BEGIN
  SELECT * INTO service FROM public.services WHERE id = p_service_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Service not found.'; END IF;
  PERFORM public.assert_member_migration_access(p_actor_id, ARRAY[service.church_branch_id], 'attendance.record');
  IF NOT EXISTS (SELECT 1 FROM public.church_branches WHERE id = service.church_branch_id AND is_active)
     OR service.status IN ('completed', 'cancelled')
     OR (service.service_date + coalesce(service.start_time, '00:00'::time)) AT TIME ZONE 'Asia/Manila' > clock_timestamp() THEN
    RAISE EXCEPTION 'Visitor attendance is allowed only while a service is ongoing.';
  END IF;
  INSERT INTO public.visitor_attendance (id, service_id, visitor_name, check_in_time, recorded_by)
  VALUES (p_request_id, p_service_id, btrim(p_visitor_name), coalesce(p_check_in_time, clock_timestamp()), p_actor_id)
  ON CONFLICT (id) DO NOTHING;
  IF NOT FOUND AND NOT EXISTS (
    SELECT 1 FROM public.visitor_attendance WHERE id = p_request_id AND service_id = p_service_id
      AND recorded_by = p_actor_id AND visitor_name = btrim(p_visitor_name)
  ) THEN RAISE EXCEPTION 'Attendance request already used.'; END IF;
END;
$$;
REVOKE ALL ON FUNCTION public.record_visitor_attendance(uuid,uuid,uuid,text,timestamptz) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.record_visitor_attendance(uuid,uuid,uuid,text,timestamptz) TO service_role;

COMMIT;
