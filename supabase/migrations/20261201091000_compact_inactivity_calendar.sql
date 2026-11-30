BEGIN;
-- Keep the branch calendar ordered once and bound query-local sort memory.
CREATE OR REPLACE FUNCTION public.compute_member_monitoring(p_branch_ids uuid[],p_today date)
RETURNS jsonb LANGUAGE plpgsql STABLE SET search_path=public,pg_temp SET work_mem='12MB' AS $$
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
 ), calendars AS MATERIALIZED (
  SELECT branch_id,array_agg(week ORDER BY week DESC) weeks FROM home_weeks GROUP BY branch_id
 ), flags AS MATERIALIZED (
  SELECT member_id,
   array_agg(week) FILTER (WHERE present) present_weeks,
   array_agg(week) FILTER (WHERE excused AND NOT present) excused_weeks
  FROM attended_weeks GROUP BY member_id
 ), metrics AS (
  SELECT p.id, summary.streak, summary.eligible, summary.attended
  FROM population p
  LEFT JOIN calendars c ON c.branch_id=p.branch_id
  LEFT JOIN flags f ON f.member_id=p.id
  CROSS JOIN LATERAL (
   SELECT coalesce(min(ordinal) FILTER(WHERE present)-1,count(*)) streak,
    count(*) FILTER(WHERE ordinal<=8) eligible,
    count(*) FILTER(WHERE ordinal<=8 AND present) attended
   FROM (
    SELECT row_number() OVER (ORDER BY w.position) ordinal,
      w.week=ANY(coalesce(f.present_weeks,ARRAY[]::date[])) present
    FROM unnest(c.weeks) WITH ORDINALITY w(week,position)
    WHERE w.week>=p.monitoring_week
      AND NOT (w.week=ANY(coalesce(f.excused_weeks,ARRAY[]::date[])))
   ) eligible_weeks
  ) summary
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


COMMIT;
