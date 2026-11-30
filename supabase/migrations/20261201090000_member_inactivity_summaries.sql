BEGIN;

-- Share the monitoring rules while keeping authorization at each entry point.
CREATE FUNCTION public.compute_member_monitoring(p_branch_ids uuid[],p_today date)
RETURNS jsonb LANGUAGE plpgsql STABLE SET search_path=public,pg_temp AS $$
DECLARE result jsonb;
BEGIN
 IF p_branch_ids IS NULL OR array_position(p_branch_ids,NULL) IS NOT NULL OR p_today IS NULL
 OR p_today>(statement_timestamp() AT TIME ZONE 'Asia/Manila')::date THEN
  RAISE EXCEPTION 'Invalid monitoring filters.';
 END IF;
 WITH population AS MATERIALIZED (
  SELECT m.id,m.church_branch_id branch_id,b.inactivity_threshold_weeks threshold,
   CASE WHEN isfinite(m.created_at) THEN (m.created_at AT TIME ZONE 'Asia/Manila')::date END registered,
   CASE WHEN NOT coalesce(isfinite(m.created_at),false) THEN NULL
    WHEN extract(isodow FROM m.created_at AT TIME ZONE 'Asia/Manila')=1
    THEN (m.created_at AT TIME ZONE 'Asia/Manila')::date
    ELSE date_trunc('week',m.created_at AT TIME ZONE 'Asia/Manila')::date+7 END monitoring_week
  FROM public.members m JOIN public.church_branches b ON b.id=m.church_branch_id
  WHERE m.church_branch_id=ANY(p_branch_ids) AND NOT m.is_archived AND b.is_active
 ), home_weeks AS (
  SELECT DISTINCT s.church_branch_id branch_id,date_trunc('week',s.service_date::timestamp)::date week
  FROM public.services s WHERE s.church_branch_id=ANY(p_branch_ids) AND s.status='completed'
   AND s.service_date<=p_today AND s.service_date<date_trunc('week',p_today::timestamp)::date
 ), participation AS MATERIALIZED (
  SELECT a.member_id,a.attendance_status,s.id service_id,s.church_branch_id branch_id,s.service_date,
   date_trunc('week',s.service_date::timestamp)::date week,p.branch_id home_branch
  FROM population p JOIN public.attendance_records a ON a.member_id=p.id
   JOIN public.services s ON s.id=a.service_id
  WHERE a.attendance_status IN ('present','excused') AND s.status='completed'
   AND s.service_date<=p_today AND s.service_date>=p.registered
 ), attended_weeks AS (
  SELECT member_id,week,bool_or(attendance_status='present') present,
   bool_or(attendance_status='excused' AND branch_id=home_branch) excused
  FROM participation GROUP BY member_id,week
 ), latest AS (
  SELECT DISTINCT ON(member_id) member_id,service_id,service_date FROM participation
  WHERE attendance_status='present' ORDER BY member_id,service_date DESC,service_id
 ), ranked_weeks AS (
  SELECT p.id,coalesce(a.present,false) present,
   row_number() OVER(PARTITION BY p.id ORDER BY w.week DESC) ordinal
  FROM population p JOIN home_weeks w ON w.branch_id=p.branch_id AND w.week>=p.monitoring_week
   LEFT JOIN attended_weeks a ON a.member_id=p.id AND a.week=w.week
  WHERE NOT coalesce(a.excused,false) OR coalesce(a.present,false)
 ), metrics AS (
  SELECT id,coalesce(min(ordinal) FILTER(WHERE present)-1,count(*)) streak,
   count(*) FILTER(WHERE ordinal<=8) eligible,count(*) FILTER(WHERE ordinal<=8 AND present) attended
  FROM ranked_weeks GROUP BY id
 )
 SELECT coalesce(jsonb_agg(jsonb_build_object(
  'memberId',p.id,'branchId',p.branch_id,'monitoringStartDate',p.registered,
  'inactivityThresholdWeeks',p.threshold,'lastAttendedDate',l.service_date,'lastAttendedServiceId',l.service_id,
  'recentEligibleWeeks',coalesce(m.eligible,0),'recentAttendedWeeks',coalesce(m.attended,0),
  'recentAttendanceRate',CASE WHEN m.eligible>0 THEN m.attended::numeric/m.eligible*100 ELSE NULL END,
  'calculationStatus',CASE WHEN p.registered IS NULL THEN 'eligibility_unknown' ELSE 'evaluated' END,
  'consecutiveAbsentWeeks',CASE WHEN p.registered IS NOT NULL THEN coalesce(m.streak,0) END,
  'needsFollowUp',CASE WHEN p.registered IS NOT NULL THEN coalesce(m.streak,0)>=p.threshold END,
  'remainingWeeksBeforeFollowUp',CASE WHEN p.registered IS NOT NULL THEN greatest(0,p.threshold-coalesce(m.streak,0)) END
 ) ORDER BY p.id),'[]'::jsonb) INTO result
 FROM population p LEFT JOIN metrics m ON m.id=p.id LEFT JOIN latest l ON l.member_id=p.id;
 RETURN result;
END; $$;

REVOKE ALL ON FUNCTION public.compute_member_monitoring(uuid[],date) FROM PUBLIC,anon,authenticated,service_role;

CREATE OR REPLACE FUNCTION public.get_report_monitoring(p_actor_id uuid,p_branch_ids uuid[],p_today date)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=public,pg_temp AS $$
BEGIN
 PERFORM public.assert_member_migration_access(p_actor_id,p_branch_ids,'reports.view');
 RETURN public.compute_member_monitoring(p_branch_ids,p_today);
END;
$$;

CREATE FUNCTION public.get_branch_member_inactivity(p_actor_id uuid,p_branch_id uuid,p_today date)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=public,pg_temp AS $$
DECLARE result jsonb;
BEGIN
 PERFORM public.assert_member_migration_access(p_actor_id,ARRAY[p_branch_id],'inactivity.view');
 IF NOT EXISTS (SELECT 1 FROM public.church_branches WHERE id=p_branch_id AND is_active) THEN
  RAISE EXCEPTION 'The selected branch does not exist or is inactive.';
 END IF;
 SELECT coalesce(jsonb_agg(summary || jsonb_build_object(
   'memberName',coalesce(nullif(btrim(concat_ws(' ',m.first_name,m.middle_name,m.last_name)),''),'Unnamed member'),
   'memberLastName',m.last_name,
   'memberStatus',m.member_status
 ) ORDER BY m.id),'[]'::jsonb)
 INTO result
 FROM jsonb_array_elements(public.compute_member_monitoring(ARRAY[p_branch_id],p_today)) AS rows(summary)
 JOIN public.members m ON m.id=(summary->>'memberId')::uuid;
 RETURN result;
END;
$$;

REVOKE ALL ON FUNCTION public.get_branch_member_inactivity(uuid,uuid,date) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.get_branch_member_inactivity(uuid,uuid,date) TO service_role;

COMMIT;
