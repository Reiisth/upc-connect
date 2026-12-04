BEGIN;

UPDATE public.permissions
SET description = 'Permanently delete services and their attendance records while retaining contributions.'
WHERE key = 'services.delete';

ALTER TABLE public.financial_contributions ADD COLUMN deleted_service_name text;

CREATE FUNCTION public.preserve_contributions_on_service_delete() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
BEGIN
  UPDATE public.financial_contributions
  SET deleted_service_name = OLD.name, service_id = NULL
  WHERE service_id = OLD.id;
  RETURN OLD;
END;
$$;
REVOKE ALL ON FUNCTION public.preserve_contributions_on_service_delete() FROM PUBLIC, anon, authenticated, service_role;

CREATE TRIGGER preserve_contributions_on_service_delete
BEFORE DELETE ON public.services
FOR EACH ROW EXECUTE FUNCTION public.preserve_contributions_on_service_delete();

ALTER TABLE public.attendance_records
  DROP CONSTRAINT attendance_records_service_id_fkey,
  ADD CONSTRAINT attendance_records_service_id_fkey
    FOREIGN KEY (service_id) REFERENCES public.services (id) ON DELETE CASCADE;

-- One bounded record page and complete filtered summaries. Receiving branch,
-- rather than the contributor's current home branch, governs historical access.
CREATE OR REPLACE FUNCTION public.get_contribution_list_page(
 p_actor_id uuid,p_branch_ids uuid[],p_from date,p_to date,p_search text DEFAULT '',
 p_type text DEFAULT 'all',p_payment text DEFAULT 'all',p_sort text DEFAULT 'newest',
 p_page integer DEFAULT 1,p_page_size integer DEFAULT 10
) RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=public,pg_temp AS $$
DECLARE
 previous_to date:=p_from-1;
 previous_from date:=p_from-(p_to-p_from+1);
 result jsonb;
BEGIN
 IF p_branch_ids IS NULL OR array_position(p_branch_ids,NULL) IS NOT NULL
 OR p_from IS NULL OR p_to IS NULL OR NOT isfinite(p_from) OR NOT isfinite(p_to) OR p_from>p_to
 OR p_search IS NULL OR length(p_search)>500
 OR p_type IS NULL OR p_type NOT IN ('all','tithe','love_offering','other')
 OR p_payment IS NULL OR p_payment NOT IN ('all','cash','gcash','bank_transfer','other')
 OR p_sort IS NULL OR p_sort NOT IN ('newest','oldest','name_asc','name_desc',
  'date_asc','date_desc','contributor_asc','contributor_desc','type_asc','type_desc',
  'branch_asc','branch_desc','service_asc','service_desc','payment_asc','payment_desc',
  'amount_asc','amount_desc','recorder_asc','recorder_desc')
 OR p_page IS NULL OR p_page<1 OR p_page_size IS NULL OR p_page_size<1 OR p_page_size>100 THEN
  RAISE EXCEPTION 'Invalid contribution filters.';
 END IF;
 PERFORM public.assert_member_migration_access(p_actor_id,p_branch_ids,'contributions.view');

 WITH named AS (
  SELECT f.*, CASE f.contributor_type
    WHEN 'anonymous' THEN 'Anonymous'
    WHEN 'visitor' THEN coalesce(f.visitor_name,'Unknown visitor')
    ELSE coalesce(nullif(concat_ws(' ',nullif(m.first_name,''),nullif(m.middle_name,''),nullif(m.last_name,'')),''),'Unnamed member') END contributor_name,
   m.last_name,home.name home_branch_name
  FROM public.financial_contributions f LEFT JOIN public.members m ON m.id=f.member_id
   LEFT JOIN public.church_branches home ON home.id=m.church_branch_id
  WHERE f.church_branch_id=ANY(p_branch_ids) AND f.contribution_date BETWEEN previous_from AND p_to
   AND (p_type='all' OR f.contribution_type=p_type) AND (p_payment='all' OR f.payment_method=p_payment)
 ), filtered AS MATERIALIZED (
  SELECT * FROM named WHERE strpos(lower(contributor_name),lower(btrim(p_search)))>0
 ), current_rows AS MATERIALIZED (
  SELECT f.*,b.name branch_name,b.code branch_code,b.is_active branch_active,coalesce(s.name, f.deleted_service_name || ' (service deleted)') service_name,p.display_name recorder_name,
   CASE WHEN f.contributor_type='member' THEN
    coalesce(nullif(btrim(f.last_name),''),substring(btrim(f.contributor_name) FROM '[^[:space:]]+$'),'')||', '||btrim(f.contributor_name)
    ELSE f.contributor_name END contributor_sort
  FROM filtered f JOIN public.church_branches b ON b.id=f.church_branch_id
   LEFT JOIN public.services s ON s.id=f.service_id LEFT JOIN public.profiles p ON p.id=f.recorded_by
  WHERE f.contribution_date BETWEEN p_from AND p_to
 ), totals AS (
  SELECT count(*) count,coalesce(sum(amount),0)::numeric(30,2)::text amount,
   round(sum(amount)/nullif(count(*),0),2)::text average FROM current_rows
 ), previous_totals AS (
  SELECT count(*) count,coalesce(sum(amount),0)::numeric(30,2)::text amount,
   round(sum(amount)/nullif(count(*),0),2)::text average FROM filtered WHERE contribution_date BETWEEN previous_from AND previous_to
 ), paging AS (
  SELECT greatest(1,least(p_page,((t.count+p_page_size-1)/p_page_size)::integer)) page,t.count FROM totals t
 ), page_rows AS (
  SELECT c.*,row_number() OVER(ORDER BY
   CASE WHEN p_sort='date_asc' OR p_sort='oldest' THEN c.contribution_date END ASC,
   CASE WHEN p_sort IN ('newest','date_desc') THEN c.contribution_date END DESC,
   CASE WHEN p_sort='amount_asc' THEN c.amount END ASC,
   CASE WHEN p_sort='amount_desc' THEN c.amount END DESC,
   CASE WHEN p_sort='contributor_asc' THEN lower(c.contributor_sort) END ASC NULLS LAST,
   CASE WHEN p_sort='contributor_desc' THEN lower(c.contributor_sort) END DESC NULLS LAST,
   CASE WHEN p_sort='name_asc' THEN lower(c.contributor_name) END ASC,
   CASE WHEN p_sort='name_desc' THEN lower(c.contributor_name) END DESC,
   CASE WHEN p_sort='type_asc' THEN c.contribution_type END ASC,
   CASE WHEN p_sort='type_desc' THEN c.contribution_type END DESC,
   CASE WHEN p_sort='branch_asc' THEN lower(concat_ws(' ',c.branch_name,c.branch_code)) END ASC,
   CASE WHEN p_sort='branch_desc' THEN lower(concat_ws(' ',c.branch_name,c.branch_code)) END DESC,
   CASE WHEN p_sort='service_asc' THEN lower(coalesce(c.service_name,'â€”')) END ASC,
   CASE WHEN p_sort='service_desc' THEN lower(coalesce(c.service_name,'â€”')) END DESC,
   CASE WHEN p_sort='payment_asc' THEN c.payment_method END ASC,
   CASE WHEN p_sort='payment_desc' THEN c.payment_method END DESC,
   CASE WHEN p_sort='recorder_asc' THEN lower(coalesce(c.recorder_name,CASE WHEN c.recorded_by IS NULL THEN 'â€”' ELSE 'Staff account' END)) END ASC,
   CASE WHEN p_sort='recorder_desc' THEN lower(coalesce(c.recorder_name,CASE WHEN c.recorded_by IS NULL THEN 'â€”' ELSE 'Staff account' END)) END DESC,
   CASE WHEN p_sort NOT IN ('name_asc','name_desc') THEN c.contribution_date END DESC,c.id ASC) ordinal
  FROM current_rows c
 ), records AS (
  SELECT coalesce(jsonb_agg(jsonb_build_object(
   'id',c.id,'memberId',c.member_id,'contributorType',c.contributor_type,'visitorName',c.visitor_name,
   'memberName',CASE WHEN c.member_id IS NOT NULL THEN c.contributor_name END,'memberLastName',c.last_name,
   'memberHomeBranchName',c.home_branch_name,'serviceId',c.service_id,'serviceName',c.service_name,
   'churchBranchId',c.church_branch_id,'branch',jsonb_build_object('id',c.church_branch_id,'name',c.branch_name,'code',c.branch_code,'isActive',c.branch_active),
   'contributionType',c.contribution_type,'amount',c.amount::text,'contributionDate',c.contribution_date,
   'paymentMethod',c.payment_method,'recordedBy',c.recorded_by,'recordedByName',c.recorder_name,'notes',c.notes
  ) ORDER BY c.ordinal),'[]'::jsonb) data
  FROM page_rows c,paging p WHERE c.ordinal>(p.page::bigint-1)*p_page_size AND c.ordinal<=p.page::bigint*p_page_size
 ), trend AS (
  SELECT coalesce(jsonb_agg(jsonb_build_object('branchId',NULL,'period',t.period,'value',t.amount,'water',0,'holyGhost',0) ORDER BY t.period),'[]'::jsonb) data
  FROM (SELECT date_trunc('month',contribution_date)::date period,sum(amount)::numeric(30,2)::text amount FROM current_rows GROUP BY 1) t
 ), breakdown AS (
  SELECT jsonb_agg(jsonb_build_object('branchId',NULL,'label',kind,'value',coalesce(amount,0)::numeric(30,2)::text) ORDER BY ordinal) data
  FROM unnest(ARRAY['member','visitor','anonymous']) WITH ORDINALITY kinds(kind,ordinal)
   LEFT JOIN (SELECT contributor_type,sum(amount) amount FROM current_rows GROUP BY 1) t ON t.contributor_type=kind
 ), bounds AS (
  SELECT min(contribution_date) first_date,max(contribution_date) last_date FROM public.financial_contributions WHERE church_branch_id=ANY(p_branch_ids)
 ) SELECT jsonb_build_object('records',r.data,'total',p.count,'page',p.page,
  'dateBounds',jsonb_build_object('from',b.first_date,'to',b.last_date),
  'summary',jsonb_build_object('module','contributions','from',p_from,'to',p_to,
   'totals',jsonb_build_array(to_jsonb(t)||jsonb_build_object('branchId',NULL)),
   'comparison',jsonb_build_object('from',previous_from,'to',previous_to,'totals',jsonb_build_array(to_jsonb(pt)||jsonb_build_object('branchId',NULL))),
   'trend',tr.data,'breakdown',br.data)) INTO result
 FROM records r,totals t,previous_totals pt,paging p,trend tr,breakdown br,bounds b;
 RETURN result;
END; $$;
REVOKE ALL ON FUNCTION public.get_contribution_list_page(uuid,uuid[],date,date,text,text,text,text,integer,integer) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.get_contribution_list_page(uuid,uuid[],date,date,text,text,text,text,integer,integer) TO service_role;
COMMIT;
