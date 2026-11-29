BEGIN;

INSERT INTO public.permissions(key,name,description,is_active) VALUES
 ('administration.export_data','Export system data','Download authorized branch records as CSV or Excel.',true),
 ('administration.logs.view','View system activity','Review branch-scoped system activity and sample provenance.',true)
ON CONFLICT(key) DO NOTHING;
INSERT INTO public.role_permissions(role_id,permission_id)
SELECT r.id,p.id FROM public.roles r CROSS JOIN public.permissions p
WHERE r.key='system_admin' AND p.key IN ('administration.export_data','administration.logs.view') ON CONFLICT DO NOTHING;

CREATE TABLE public.system_activity (
 id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
 actor_id uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
 branch_id uuid REFERENCES public.church_branches(id) ON DELETE SET NULL,
 action text NOT NULL CHECK(length(action) BETWEEN 1 AND 80),
 resource text NOT NULL CHECK(length(resource) BETWEEN 1 AND 80),
 entity_id text CHECK(length(entity_id)<=100),
 source text NOT NULL CHECK(source IN ('application','database','sample')),
 details jsonb NOT NULL DEFAULT '{}'::jsonb CHECK(jsonb_typeof(details)='object' AND octet_length(details::text)<=4096),
 occurred_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 recorded_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 sample_key text UNIQUE,
 CHECK((source='sample')=(sample_key IS NOT NULL))
);
CREATE INDEX system_activity_date ON public.system_activity(occurred_at DESC,id DESC);
CREATE INDEX system_activity_branch_date ON public.system_activity(branch_id,occurred_at DESC,id DESC);
ALTER TABLE public.system_activity ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.system_activity FROM PUBLIC,anon,authenticated,service_role;
GRANT SELECT ON public.system_activity TO service_role;

CREATE FUNCTION public.append_system_activity(p_actor_id uuid,p_branch_ids uuid[],p_action text,p_resource text,p_details jsonb DEFAULT '{}'::jsonb)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=public,pg_temp AS $$
DECLARE branch uuid; permission text;
BEGIN
 IF p_actor_id IS NULL OR p_action IS NULL OR p_resource IS NULL OR p_branch_ids IS NULL OR cardinality(p_branch_ids)>100 OR array_position(p_branch_ids,NULL) IS NOT NULL OR
 p_resource NOT IN ('dashboard','members','services','attendance','baptisms','contributions','inactivity','follow_ups','administration','accounts','profile','account','exports','activity') OR
 p_action NOT IN ('page.opened','data.exported','account.signed_in','account.signed_out') OR
 p_details IS NULL OR jsonb_typeof(p_details)<>'object' OR octet_length(p_details::text)>4096 OR
 EXISTS(SELECT 1 FROM jsonb_object_keys(p_details) k WHERE k NOT IN ('format','kind','rows','from','to')) THEN
  RAISE EXCEPTION 'Invalid activity event.';
 END IF;
 permission:=CASE WHEN p_action='data.exported' THEN 'administration.export_data'
 WHEN p_resource='dashboard' THEN 'reports.view' WHEN p_resource='follow_ups' THEN 'follow_ups.view'
 WHEN p_resource='administration' THEN 'administration.view' WHEN p_resource='exports' THEN 'administration.export_data'
 WHEN p_resource='accounts' THEN 'accounts.view' WHEN p_resource='profile' THEN 'profile.view'
 WHEN p_resource='account' THEN 'profile.view' WHEN p_resource='activity' THEN 'administration.logs.view' ELSE p_resource||'.view' END;
 PERFORM public.assert_member_migration_access(p_actor_id,p_branch_ids,permission);
 -- One event per selected branch makes All-branch views visible within each
 -- authorized branch, without exposing global administration events elsewhere.
 IF cardinality(p_branch_ids)=0 THEN
  INSERT INTO system_activity(actor_id,action,resource,source,details) VALUES(p_actor_id,p_action,p_resource,'application',p_details);
 ELSE
  FOREACH branch IN ARRAY p_branch_ids LOOP
   INSERT INTO system_activity(actor_id,branch_id,action,resource,source,details) VALUES(p_actor_id,branch,p_action,p_resource,'application',p_details);
  END LOOP;
 END IF;
END; $$;
REVOKE ALL ON FUNCTION public.append_system_activity(uuid,uuid[],text,text,jsonb) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.append_system_activity(uuid,uuid[],text,text,jsonb) TO service_role;

CREATE FUNCTION public.capture_system_activity() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public,pg_temp AS $$
DECLARE row_data jsonb; prior_data jsonb; actor uuid; branch uuid; resource_name text; event_action text; caller_role text;
BEGIN
 row_data:=CASE WHEN TG_OP='DELETE' THEN to_jsonb(OLD) ELSE to_jsonb(NEW) END;
 prior_data:=CASE WHEN TG_OP='UPDATE' THEN to_jsonb(OLD) ELSE '{}'::jsonb END;
 IF TG_OP='UPDATE' AND (row_data-'updated_at')=(prior_data-'updated_at') THEN RETURN NEW; END IF;
 caller_role:=current_setting('role',true);
 actor:=auth.uid();
 IF actor IS NULL AND caller_role NOT IN ('anon','authenticated') THEN
  actor:=coalesce(nullif(current_setting('request.headers',true),'')::jsonb->>'x-upc-actor',
    nullif(current_setting('upc.activity_actor_id',true),''),row_data->>'recorded_by',row_data->>'created_by')::uuid;
 END IF;
 IF actor IS NOT NULL AND NOT EXISTS(SELECT 1 FROM profiles WHERE id=actor) THEN actor:=NULL; END IF;
 -- Owner maintenance/fixture SQL is not represented as an app user's activity.
 IF actor IS NULL AND session_user='postgres' AND caller_role NOT IN ('authenticated','service_role') THEN
  IF TG_OP='DELETE' THEN RETURN OLD; END IF; RETURN NEW;
 END IF;
 branch:=coalesce(CASE WHEN TG_TABLE_NAME='church_branches' THEN row_data->>'id' END,row_data->>'church_branch_id',row_data->>'branch_id',row_data->>'from_branch_id',row_data->>'to_branch_id')::uuid;
 resource_name:=TG_TABLE_NAME;
 event_action:=CASE WHEN TG_OP='INSERT' THEN 'record.created' WHEN TG_OP='DELETE' THEN 'record.deleted'
  WHEN row_data->>'is_archived'='true' AND prior_data->>'is_archived'='false' OR row_data->>'archived_at' IS NOT NULL AND prior_data->>'archived_at' IS NULL THEN 'record.archived'
  WHEN row_data->>'is_archived'='false' AND prior_data->>'is_archived'='true' OR row_data->>'archived_at' IS NULL AND prior_data->>'archived_at' IS NOT NULL THEN 'record.restored'
  ELSE 'record.updated' END;
 INSERT INTO system_activity(actor_id,branch_id,action,resource,entity_id,source,details)
 VALUES(actor,branch,event_action,resource_name,coalesce(row_data->>'id',row_data->>'key',row_data->>'user_id'),'database',
   CASE WHEN TG_OP='UPDATE' THEN jsonb_build_object('changedFields',coalesce((SELECT jsonb_agg(k ORDER BY k) FROM jsonb_object_keys(row_data) k WHERE k<>'updated_at' AND row_data->k IS DISTINCT FROM prior_data->k),'[]'::jsonb)) ELSE '{}'::jsonb END);
 IF TG_OP='DELETE' THEN RETURN OLD; END IF; RETURN NEW;
END; $$;
REVOKE ALL ON FUNCTION public.capture_system_activity() FROM PUBLIC,anon,authenticated,service_role;
DO $$DECLARE table_name text; BEGIN
 FOREACH table_name IN ARRAY ARRAY['members','services','attendance_records','baptism_records','financial_contributions','member_follow_ups','member_migrations','profiles','account_members','user_roles','user_branch_access','roles','role_permissions','church_branches','departments','service_types','member_field_definitions','historical_import_batches'] LOOP
  EXECUTE format('CREATE TRIGGER capture_system_activity AFTER INSERT OR UPDATE OR DELETE ON public.%I FOR EACH ROW EXECUTE FUNCTION public.capture_system_activity()',table_name);
 END LOOP;
END; $$;

CREATE FUNCTION public.get_system_activity_page(p_actor_id uuid,p_branch_ids uuid[],p_include_global boolean,p_from date,p_to date,
 p_search text DEFAULT '',p_source text DEFAULT 'all',p_action text DEFAULT 'all',p_page integer DEFAULT 1,p_sort text DEFAULT 'newest')
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=public,pg_temp AS $$
DECLARE result jsonb;
BEGIN
 IF p_branch_ids IS NULL OR array_position(p_branch_ids,NULL) IS NOT NULL OR p_from IS NULL OR p_to IS NULL OR NOT isfinite(p_from) OR NOT isfinite(p_to) OR p_from>p_to
 OR p_search IS NULL OR length(p_search)>200 OR p_source IS NULL OR p_source NOT IN ('all','application','database','sample')
 OR p_action IS NULL OR p_action NOT IN ('all','page.opened','data.exported','record.created','record.updated','record.deleted','record.archived','record.restored','account.signed_in','account.signed_out')
 OR p_sort IS NULL OR p_sort NOT IN ('newest','when_asc','when_desc','actor_asc','actor_desc','activity_asc','activity_desc','branch_asc','branch_desc','source_asc','source_desc') OR p_page IS NULL OR p_page<1 THEN RAISE EXCEPTION 'Invalid activity filters.'; END IF;
 PERFORM public.assert_member_migration_access(p_actor_id,p_branch_ids,'administration.logs.view');
 IF p_include_global AND NOT EXISTS(SELECT 1 FROM user_roles u JOIN roles r ON r.id=u.role_id WHERE u.user_id=p_actor_id AND r.key='system_admin' AND r.is_active) THEN RAISE EXCEPTION 'Global activity is outside your access.'; END IF;
 WITH filtered AS MATERIALIZED (
  SELECT l.id::text,l.actor_id,l.branch_id,l.action,l.resource,l.entity_id,l.source,l.details,l.occurred_at,l.recorded_at,
    coalesce(p.display_name,'System') actor_name,b.name branch_name
  FROM system_activity l LEFT JOIN profiles p ON p.id=l.actor_id LEFT JOIN church_branches b ON b.id=l.branch_id
  WHERE (l.branch_id=ANY(p_branch_ids) OR p_include_global AND l.branch_id IS NULL)
   AND l.occurred_at>=p_from::timestamp AT TIME ZONE 'Asia/Manila' AND l.occurred_at<(p_to+1)::timestamp AT TIME ZONE 'Asia/Manila'
   AND (p_source='all' OR l.source=p_source) AND (p_action='all' OR l.action=p_action)
   AND (btrim(p_search)='' OR strpos(lower(concat_ws(' ',p.display_name,l.action,l.resource,b.name)),lower(btrim(p_search)))>0)
 ), total AS(SELECT count(*) count FROM filtered), paging AS(SELECT greatest(1,least(p_page,ceil(count/20.0)::int)) page,count FROM total),
 ranked AS(SELECT f.*,row_number() OVER(ORDER BY
 CASE WHEN p_sort='when_asc' THEN occurred_at END ASC,
 CASE WHEN p_sort='actor_asc' THEN lower(actor_name) END ASC,CASE WHEN p_sort='actor_desc' THEN lower(actor_name) END DESC,
 CASE WHEN p_sort='activity_asc' THEN concat_ws(' ',action,resource) END ASC,CASE WHEN p_sort='activity_desc' THEN concat_ws(' ',action,resource) END DESC,
 CASE WHEN p_sort='branch_asc' THEN lower(branch_name) END ASC,CASE WHEN p_sort='branch_desc' THEN lower(branch_name) END DESC,
 CASE WHEN p_sort='source_asc' THEN source END ASC,CASE WHEN p_sort='source_desc' THEN source END DESC,
 occurred_at DESC,id::bigint DESC) ordinal FROM filtered f),
 records AS(SELECT * FROM ranked ORDER BY ordinal LIMIT 20 OFFSET (SELECT (page::bigint-1)*20 FROM paging))
 SELECT jsonb_build_object('rows',coalesce((SELECT jsonb_agg(to_jsonb(r)-'ordinal' ORDER BY ordinal) FROM records r),'[]'::jsonb),
  'total',count,'page',page,'pageSize',20) INTO result FROM paging;
 RETURN result;
END; $$;
REVOKE ALL ON FUNCTION public.get_system_activity_page(uuid,uuid[],boolean,date,date,text,text,text,integer,text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.get_system_activity_page(uuid,uuid[],boolean,date,date,text,text,text,integer,text) TO service_role;
COMMIT;
