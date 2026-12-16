BEGIN;

-- Completion is permanent, including for legacy/imported rows without ended_at.
-- Do not depend on RLS: trusted server writes and cascading deletes run here too.
CREATE FUNCTION public.protect_completed_service() RETURNS trigger
LANGUAGE plpgsql SET search_path = public, pg_temp AS $$
BEGIN
  IF OLD.status = 'completed' THEN
    IF TG_OP = 'DELETE' THEN
      RAISE EXCEPTION 'Completed services cannot be permanently deleted.';
    END IF;
    IF NEW.status IS DISTINCT FROM OLD.status THEN
      RAISE EXCEPTION 'Completed services cannot be reverted or cancelled.';
    END IF;
  END IF;
  IF TG_OP = 'DELETE' THEN RETURN OLD; END IF;
  RETURN NEW;
END;
$$;

-- Alphabetically before contribution preservation: reject before touching history.
CREATE TRIGGER a_protect_completed_service_delete
BEFORE DELETE ON public.services
FOR EACH ROW EXECUTE FUNCTION public.protect_completed_service();
CREATE TRIGGER a_protect_completed_service_status
BEFORE UPDATE OF status ON public.services
FOR EACH ROW EXECUTE FUNCTION public.protect_completed_service();

REVOKE ALL ON FUNCTION public.protect_completed_service() FROM PUBLIC, anon, authenticated, service_role;
COMMENT ON FUNCTION public.protect_completed_service() IS
  'Completion is irreversible. Reject completed service deletion (including cascades) and status changes for all normal database roles.';

-- Keep parent FKs restrictive, attendance ON DELETE CASCADE, and the existing
-- contribution preservation trigger unchanged for never-completed services.
COMMIT;
