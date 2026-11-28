BEGIN;

INSERT INTO public.permissions(key,name,description,is_active)
VALUES('administration.import_data','Import historical data','Preview and add historical records from spreadsheets. Requires the corresponding create/record permission.',true)
ON CONFLICT(key) DO NOTHING;
INSERT INTO public.role_permissions(role_id,permission_id)
SELECT r.id,p.id FROM public.roles r CROSS JOIN public.permissions p
WHERE r.key='system_admin' AND p.key='administration.import_data'
ON CONFLICT DO NOTHING;

CREATE TABLE public.historical_import_batches (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 actor_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT,
 branch_id uuid NOT NULL REFERENCES public.church_branches(id) ON DELETE RESTRICT,
 kind text NOT NULL CHECK(kind IN ('members','services','attendance','baptisms','contributions')),
 source text NOT NULL CHECK(length(source) BETWEEN 1 AND 80),
 file_name text NOT NULL CHECK(length(file_name) BETWEEN 1 AND 180),
 file_hash text NOT NULL CHECK(file_hash ~ '^[0-9a-f]{64}$'),
 status text NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','ready','invalid','committing','imported')),
 payload jsonb CHECK(payload IS NULL OR jsonb_typeof(payload)='array' AND jsonb_array_length(payload) BETWEEN 1 AND 500),
 row_count integer NOT NULL CHECK(row_count BETWEEN 1 AND 500),
 imported_count integer NOT NULL DEFAULT 0,
 skipped_count integer NOT NULL DEFAULT 0,
 created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 imported_at timestamptz
);
CREATE INDEX historical_import_batches_actor_date ON public.historical_import_batches(actor_id,created_at DESC);

CREATE TABLE public.historical_import_keys (
 branch_id uuid NOT NULL REFERENCES public.church_branches(id) ON DELETE RESTRICT,
 source text NOT NULL,
 kind text NOT NULL CHECK(kind IN ('members','services','attendance','baptisms','contributions')),
 external_id text NOT NULL CHECK(length(external_id) BETWEEN 1 AND 120),
 record_id uuid NOT NULL,
 fingerprint text NOT NULL,
 batch_id uuid NOT NULL REFERENCES public.historical_import_batches(id) ON DELETE RESTRICT,
 PRIMARY KEY(branch_id,source,kind,external_id)
);
ALTER TABLE public.historical_import_batches ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.historical_import_keys ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.historical_import_batches,public.historical_import_keys FROM PUBLIC,anon,authenticated,service_role;
GRANT SELECT,INSERT,DELETE ON public.historical_import_batches TO service_role;
GRANT SELECT ON public.historical_import_keys TO service_role;

CREATE FUNCTION public.resolve_historical_import_ref(p_branch uuid,p_source text,p_kind text,p_ref text)
RETURNS uuid LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=public,pg_temp AS $$
DECLARE result uuid;
BEGIN
 IF p_ref IS NULL OR btrim(p_ref)='' THEN RETURN NULL; END IF;
 SELECT record_id INTO result FROM public.historical_import_keys
 WHERE branch_id=p_branch AND source=p_source AND kind=p_kind AND external_id=p_ref;
 IF result IS NOT NULL THEN RETURN result; END IF;
 IF p_ref ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' THEN RETURN p_ref::uuid; END IF;
 RAISE EXCEPTION 'Unknown % reference. Import that record first using the same source, or use its system UUID.',p_kind;
END; $$;
REVOKE ALL ON FUNCTION public.resolve_historical_import_ref(uuid,text,text,text) FROM PUBLIC,anon,authenticated,service_role;

-- The existing attendance lifecycle stays enforced for normal application writes.
-- Only the service-only importer, inside its locked atomic transaction, can set
-- a batch to committing. No committed row ever remains in that state.
CREATE OR REPLACE FUNCTION public.guard_attendance_finalization() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public,pg_temp AS $$
DECLARE s public.services%ROWTYPE; m public.members%ROWTYPE; historical boolean:=false;
BEGIN
 IF TG_OP='UPDATE' AND (NEW.service_id<>OLD.service_id OR NEW.member_id<>OLD.member_id) THEN RAISE EXCEPTION 'Attendance identity cannot be changed.'; END IF;
 SELECT * INTO s FROM public.services WHERE id=NEW.service_id FOR UPDATE;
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

CREATE FUNCTION public.process_historical_import(p_batch_id uuid,p_actor_id uuid,p_preview boolean DEFAULT true)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=public,pg_temp AS $$
#variable_conflict use_variable
DECLARE b public.historical_import_batches%ROWTYPE; r jsonb; d jsonb; existing public.historical_import_keys%ROWTYPE;
 m public.members%ROWTYPE; s public.services%ROWTYPE; record_id uuid; member_id uuid; service_id uuid;
 results jsonb:='[]'; ready integer:=0; skipped integer:=0; errors integer:=0; row_number integer;
 permission text; event_date date; registered timestamptz; stamp timestamptz; fingerprint text; prior_flag text;
 today date:=(clock_timestamp() AT TIME ZONE 'Asia/Manila')::date; row_status text; row_message text;
 natural_key text; natural_keys text[]:='{}'; external_keys text[]:='{}';
BEGIN
 IF p_preview IS NULL THEN RAISE EXCEPTION 'Preview mode is required.'; END IF;
 SELECT * INTO b FROM public.historical_import_batches WHERE id=p_batch_id FOR UPDATE;
 IF NOT FOUND OR b.actor_id IS DISTINCT FROM p_actor_id THEN RAISE EXCEPTION 'Import preview is unavailable.'; END IF;
 PERFORM public.assert_member_migration_access(p_actor_id,ARRAY[b.branch_id],'administration.import_data');
 IF NOT EXISTS(SELECT 1 FROM public.church_branches WHERE id=b.branch_id) THEN RAISE EXCEPTION 'Import branch is unavailable.'; END IF;
 IF b.kind<>'baptisms' THEN
  permission:=CASE b.kind WHEN 'attendance' THEN 'attendance.record' ELSE b.kind||'.create' END;
  PERFORM public.assert_member_migration_access(p_actor_id,ARRAY[b.branch_id],permission);
 END IF;
 IF b.status='imported' THEN RETURN jsonb_build_object('imported',b.imported_count,'skipped',b.skipped_count,'alreadyImported',true); END IF;
 IF b.created_at < clock_timestamp()-interval '1 hour' OR b.payload IS NULL OR b.status NOT IN ('pending','ready','invalid') THEN RAISE EXCEPTION 'Preview expired. Upload and preview the file again.'; END IF;
 IF jsonb_array_length(b.payload)<>b.row_count THEN RAISE EXCEPTION 'Invalid import row count.'; END IF;
 IF NOT p_preview AND b.status<>'ready' THEN RAISE EXCEPTION 'Fix all errors and preview the file again before importing.'; END IF;
 -- Serialize imports within a branch so concurrent files cannot bypass natural
 -- duplicate checks or reuse an external ID before its mapping is visible.
 PERFORM pg_advisory_xact_lock(hashtextextended('historical-import:'||b.branch_id::text,0));
 IF NOT p_preview THEN
  UPDATE public.historical_import_batches SET status='committing' WHERE id=b.id;
  prior_flag:=current_setting('upc.historical_import_batch',true);
  PERFORM set_config('upc.historical_import_batch',b.id::text,true);
 END IF;
 FOR r IN SELECT value FROM jsonb_array_elements(b.payload) LOOP
  row_number:=(r->>'row')::integer; d:=r->'data'; member_id:=NULL; service_id:=NULL; event_date:=NULL; stamp:=NULL;
  row_status:='ready'; row_message:='Ready to import.';
  BEGIN
   IF jsonb_typeof(d)<>'object' OR coalesce(length(r->>'external_id'),0) NOT BETWEEN 1 AND 120 THEN RAISE EXCEPTION 'Invalid import row.'; END IF;
   IF r->>'external_id'=ANY(external_keys) THEN RAISE EXCEPTION 'external_id appears more than once in this file.'; END IF;
   external_keys:=array_append(external_keys,r->>'external_id');
   fingerprint:=md5(d::text);
   SELECT * INTO existing FROM public.historical_import_keys
    WHERE branch_id=b.branch_id AND source=b.source AND kind=b.kind AND external_id=r->>'external_id';
   IF FOUND THEN
    IF existing.fingerprint IS DISTINCT FROM fingerprint THEN RAISE EXCEPTION 'This external_id was previously imported with different values. Existing records cannot be overwritten.'; END IF;
    skipped:=skipped+1; row_status:='skip'; row_message:='Already imported; will be skipped.';
   ELSE
    IF b.kind='members' THEN
     IF coalesce(length(btrim(d->>'first_name')),0) NOT BETWEEN 1 AND 120 OR coalesce(length(btrim(d->>'last_name')),0) NOT BETWEEN 1 AND 120
       OR d->>'member_status' IS NULL OR d->>'member_status' NOT IN ('active','inactive') THEN RAISE EXCEPTION 'Valid member names and status are required.'; END IF;
     event_date:=(d->>'registered_on')::date;
     IF event_date IS NULL OR event_date<date '1900-01-01' OR event_date>today THEN RAISE EXCEPTION 'Registration date must be historical.'; END IF;
     registered:=event_date::timestamp AT TIME ZONE 'Asia/Manila';
     IF d->>'first_attendance_date' IS NOT NULL AND ((d->>'first_attendance_date')::date>today OR (d->>'first_attendance_date')::date<date '1900-01-01') THEN RAISE EXCEPTION 'First attendance date must be historical.'; END IF;
     IF d->>'department_id' IS NOT NULL AND NOT EXISTS(SELECT 1 FROM public.departments WHERE id=(d->>'department_id')::uuid) THEN RAISE EXCEPTION 'Department was not found.'; END IF;
     IF EXISTS(SELECT 1 FROM public.members WHERE church_branch_id=b.branch_id AND lower(btrim(first_name))=lower(btrim(d->>'first_name'))
       AND lower(btrim(last_name))=lower(btrim(d->>'last_name')) AND lower(btrim(coalesce(middle_name,'')))=lower(btrim(coalesce(d->>'middle_name','')))) THEN
       RAISE EXCEPTION 'A member with this full name already exists in this branch. Use that member UUID for related records; review possible namesakes manually.';
     END IF;
     natural_key:=jsonb_build_array('member',lower(btrim(d->>'first_name')),lower(btrim(coalesce(d->>'middle_name',''))),lower(btrim(d->>'last_name')))::text;
     IF natural_key=ANY(natural_keys) THEN RAISE EXCEPTION 'This member appears more than once in the file.'; END IF;
     natural_keys:=array_append(natural_keys,natural_key);
     IF NOT p_preview THEN
      INSERT INTO public.members(first_name,middle_name,last_name,church_branch_id,created_at,member_status,first_attendance_date,department_id,position,zone)
      VALUES(d->>'first_name',d->>'middle_name',d->>'last_name',b.branch_id,registered,d->>'member_status',(d->>'first_attendance_date')::date,(d->>'department_id')::uuid,d->>'position',(d->>'zone')::smallint)
      RETURNING id INTO record_id;
     END IF;
    ELSIF b.kind='services' THEN
     event_date:=(d->>'service_date')::date;
     IF event_date IS NULL OR event_date<date '1900-01-01' OR event_date>today OR d->>'start_time' IS NULL
      OR (event_date+(d->>'start_time')::time) AT TIME ZONE 'Asia/Manila'>clock_timestamp()
      OR d->>'status' IS NULL OR d->>'status' NOT IN ('completed','cancelled') OR coalesce(length(btrim(d->>'name')),0) NOT BETWEEN 1 AND 200 THEN RAISE EXCEPTION 'A historical date/time, name and completed/cancelled status are required.'; END IF;
     stamp:=(d->>'ended_at')::timestamptz;
     IF stamp IS NOT NULL AND (d->>'status'<>'completed' OR stamp<(event_date+(d->>'start_time')::time) AT TIME ZONE 'Asia/Manila' OR stamp>clock_timestamp()) THEN RAISE EXCEPTION 'End date/time must follow the start of a completed historical service.'; END IF;
     IF NOT EXISTS(SELECT 1 FROM public.service_types WHERE key=d->>'service_type') THEN RAISE EXCEPTION 'Service type was not found. Use its key from the reference workbook.'; END IF;
     IF EXISTS(SELECT 1 FROM public.services WHERE church_branch_id=b.branch_id AND lower(btrim(name))=lower(btrim(d->>'name')) AND service_date=event_date AND start_time=(d->>'start_time')::time AND service_type=d->>'service_type') THEN RAISE EXCEPTION 'This service already exists. Use its system UUID for attendance/contributions.'; END IF;
     natural_key:=jsonb_build_array('service',lower(btrim(d->>'name')),event_date,(d->>'start_time')::time,d->>'service_type')::text;
     IF natural_key=ANY(natural_keys) THEN RAISE EXCEPTION 'This service appears more than once in the file.'; END IF;
     natural_keys:=array_append(natural_keys,natural_key);
     IF NOT p_preview THEN
      INSERT INTO public.services(church_branch_id,name,service_type,service_date,start_time,ended_at,status,notes)
      VALUES(b.branch_id,d->>'name',d->>'service_type',event_date,(d->>'start_time')::time,stamp,d->>'status',d->>'notes') RETURNING id INTO record_id;
     END IF;
    ELSE
     IF d->>'member_ref' IS NOT NULL THEN
      member_id:=public.resolve_historical_import_ref(b.branch_id,b.source,'members',d->>'member_ref');
      SELECT * INTO m FROM public.members WHERE id=member_id FOR SHARE;
      IF NOT FOUND THEN RAISE EXCEPTION 'Member reference was not found.'; END IF;
      PERFORM public.assert_member_migration_access(p_actor_id,ARRAY[m.church_branch_id],'administration.import_data');
      IF m.church_branch_id IS NULL AND NOT EXISTS(SELECT 1 FROM public.user_roles ur JOIN public.roles roles ON roles.id=ur.role_id WHERE ur.user_id=p_actor_id AND roles.is_active AND roles.key='system_admin') THEN RAISE EXCEPTION 'Unassigned member is outside your access.'; END IF;
     END IF;
     IF d->>'service_ref' IS NOT NULL THEN
      service_id:=public.resolve_historical_import_ref(b.branch_id,b.source,'services',d->>'service_ref');
      SELECT * INTO s FROM public.services WHERE id=service_id FOR UPDATE;
      IF NOT FOUND OR s.church_branch_id<>b.branch_id THEN RAISE EXCEPTION 'Service reference must belong to the import branch.'; END IF;
      IF s.status<>'completed' OR s.service_date>today THEN RAISE EXCEPTION 'Historical links require a completed service.'; END IF;
     END IF;
     IF b.kind='attendance' THEN
      IF member_id IS NULL OR service_id IS NULL OR d->>'attendance_status' IS NULL OR d->>'attendance_status' NOT IN ('present','absent','excused') THEN RAISE EXCEPTION 'Member, completed service and attendance status are required.'; END IF;
      stamp:=(d->>'check_in_at')::timestamptz;
      IF stamp IS NOT NULL AND (d->>'attendance_status'<>'present' OR (stamp AT TIME ZONE 'Asia/Manila')::date<>s.service_date OR stamp>clock_timestamp()) THEN RAISE EXCEPTION 'Check-in must be on the historical service date, and only Present can have a check-in.'; END IF;
      IF EXISTS(SELECT 1 FROM public.attendance_records a WHERE a.service_id=service_id AND a.member_id=member_id) THEN RAISE EXCEPTION 'Attendance already exists for this member and service. It will not be overwritten.'; END IF;
      natural_key:=jsonb_build_array('attendance',service_id,member_id)::text;
      IF natural_key=ANY(natural_keys) THEN RAISE EXCEPTION 'This member/service attendance appears more than once in the file.'; END IF;
      natural_keys:=array_append(natural_keys,natural_key);
      IF NOT p_preview THEN
       INSERT INTO public.attendance_records(service_id,member_id,attendance_status,check_in_time,method,recorded_by,notes)
       VALUES(service_id,member_id,d->>'attendance_status',stamp,'manual',p_actor_id,d->>'notes') RETURNING id INTO record_id;
      END IF;
     ELSIF b.kind='baptisms' THEN
      IF member_id IS NULL OR d->>'baptism_type' IS NULL OR d->>'baptism_type' NOT IN ('water','holy_ghost') THEN RAISE EXCEPTION 'Member and a valid baptism type are required.'; END IF;
      PERFORM public.assert_member_migration_access(p_actor_id,ARRAY[b.branch_id],'baptisms.'||(d->>'baptism_type')||'.create');
      event_date:=(d->>'baptism_date')::date;
      IF event_date IS NOT NULL AND (event_date<date '1900-01-01' OR event_date>today) THEN RAISE EXCEPTION 'Baptism date must be historical or blank.'; END IF;
      IF EXISTS(SELECT 1 FROM public.baptism_records br WHERE br.member_id=member_id AND br.baptism_type=d->>'baptism_type') THEN RAISE EXCEPTION 'This member already has a baptism of this type. It will not be overwritten.'; END IF;
      natural_key:=jsonb_build_array('baptism',member_id,d->>'baptism_type')::text;
      IF natural_key=ANY(natural_keys) THEN RAISE EXCEPTION 'This member/type baptism appears more than once in the file.'; END IF;
      natural_keys:=array_append(natural_keys,natural_key);
      IF NOT p_preview THEN
       INSERT INTO public.baptism_records(member_id,baptism_type,baptism_date,church_branch_id,officiated_by,location,recorded_by,notes)
       VALUES(member_id,d->>'baptism_type',event_date,b.branch_id,d->>'officiated_by',d->>'location',p_actor_id,d->>'notes') RETURNING id INTO record_id;
      END IF;
     ELSIF b.kind='contributions' THEN
      event_date:=(d->>'contribution_date')::date;
      IF event_date IS NULL OR event_date<date '1900-01-01' OR event_date>today THEN RAISE EXCEPTION 'Contribution accounting date must be historical.'; END IF;
      IF d->>'amount' IS NULL OR (d->>'amount') !~ '^[0-9]+\.[0-9]{2}$' OR (d->>'amount')::numeric<=0 OR (d->>'amount')::numeric>9999999999.99 THEN RAISE EXCEPTION 'A positive amount with at most two decimal places is required.'; END IF;
      IF d->>'contributor_type' IS NULL OR d->>'contributor_type' NOT IN ('member','visitor','anonymous')
        OR d->>'contribution_type' IS NULL OR d->>'contribution_type' NOT IN ('tithe','love_offering','other')
        OR d->>'payment_method' IS NULL OR d->>'payment_method' NOT IN ('cash','gcash','bank_transfer','other')
        OR (d->>'contributor_type'='member' AND (member_id IS NULL OR d->>'visitor_name' IS NOT NULL))
        OR (d->>'contributor_type'='visitor' AND (member_id IS NOT NULL OR coalesce(length(btrim(d->>'visitor_name')),0) NOT BETWEEN 1 AND 160))
        OR (d->>'contributor_type'='anonymous' AND (member_id IS NOT NULL OR d->>'visitor_name' IS NOT NULL)) THEN RAISE EXCEPTION 'Contribution identity, type or payment method is invalid.'; END IF;
      IF NOT p_preview THEN
       INSERT INTO public.financial_contributions(church_branch_id,member_id,service_id,contributor_type,visitor_name,contribution_type,amount,contribution_date,payment_method,recorded_by,notes)
       VALUES(b.branch_id,member_id,service_id,d->>'contributor_type',d->>'visitor_name',d->>'contribution_type',(d->>'amount')::numeric,event_date,d->>'payment_method',p_actor_id,d->>'notes') RETURNING id INTO record_id;
      END IF;
     END IF;
    END IF;
    IF NOT p_preview THEN
     INSERT INTO public.historical_import_keys(branch_id,source,kind,external_id,record_id,fingerprint,batch_id)
     VALUES(b.branch_id,b.source,b.kind,r->>'external_id',record_id,fingerprint,b.id);
    END IF;
    ready:=ready+1;
   END IF;
  EXCEPTION WHEN OTHERS THEN
   IF NOT p_preview THEN RAISE EXCEPTION 'Row %: %. No records were imported.',row_number,SQLERRM; END IF;
   errors:=errors+1; row_status:='error'; row_message:=CASE WHEN SQLSTATE IN ('22P02','22007','22008','22003') THEN 'Invalid date, number, or reference format.' ELSE SQLERRM END;
  END;
  results:=results||jsonb_build_array(jsonb_build_object('row',row_number,'externalId',r->>'external_id','status',row_status,'message',row_message));
 END LOOP;
 IF p_preview THEN
  UPDATE public.historical_import_batches SET status=CASE WHEN errors=0 THEN 'ready' ELSE 'invalid' END,skipped_count=skipped WHERE id=b.id;
  RETURN jsonb_build_object('batchId',b.id,'rows',results,'ready',ready,'skipped',skipped,'errors',errors);
 END IF;
 PERFORM set_config('upc.historical_import_batch',coalesce(prior_flag,''),true);
 UPDATE public.historical_import_batches SET status='imported',payload=NULL,imported_count=ready,skipped_count=skipped,imported_at=clock_timestamp() WHERE id=b.id;
 RETURN jsonb_build_object('imported',ready,'skipped',skipped);
END; $$;
REVOKE ALL ON FUNCTION public.process_historical_import(uuid,uuid,boolean) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.process_historical_import(uuid,uuid,boolean) TO service_role;

COMMIT;
