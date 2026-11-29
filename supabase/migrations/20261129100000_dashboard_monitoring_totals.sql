BEGIN;

-- The dashboard consumes branch totals, not member histories or recent rates.
-- Count eligible weeks after each member's last qualifying physical attendance;
-- this preserves an unlimited absence streak without ranking every member/week.
CREATE FUNCTION public.get_report_monitoring_totals(p_actor_id uuid,p_branch_ids uuid[],p_today date)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=public,pg_temp AS $$
DECLARE result jsonb;
BEGIN
 IF p_branch_ids IS NULL OR array_position(p_branch_ids,NULL) IS NOT NULL OR p_today IS NULL
 OR p_today>(statement_timestamp() AT TIME ZONE 'Asia/Manila')::date THEN
  RAISE EXCEPTION 'Invalid monitoring filters.';
 END IF;
 PERFORM public.assert_member_migration_access(p_actor_id,p_branch_ids,'reports.view');
 WITH population AS MATERIALIZED (
  SELECT m.id,m.church_branch_id branch_id,b.inactivity_threshold_weeks threshold,
   CASE WHEN isfinite(m.created_at) THEN (m.created_at AT TIME ZONE 'Asia/Manila')::date END registered,
   CASE WHEN NOT coalesce(isfinite(m.created_at),false) THEN NULL
    WHEN extract(isodow FROM m.created_at AT TIME ZONE 'Asia/Manila')=1
     THEN (m.created_at AT TIME ZONE 'Asia/Manila')::date
    ELSE date_trunc('week',m.created_at AT TIME ZONE 'Asia/Manila')::date+7 END monitoring_week
  FROM public.members m JOIN public.church_branches b ON b.id=m.church_branch_id
  WHERE m.church_branch_id=ANY(p_branch_ids) AND NOT m.is_archived AND b.is_active
 ), home_weeks AS MATERIALIZED (
  SELECT DISTINCT s.church_branch_id branch_id,date_trunc('week',s.service_date::timestamp)::date week
  FROM public.services s WHERE s.church_branch_id=ANY(p_branch_ids) AND s.status='completed'
   AND s.service_date<date_trunc('week',p_today::timestamp)::date
 ), physical_weeks AS MATERIALIZED (
  -- Keep this narrow fact stream materialized so the planner cannot expand
  -- population x calendar before joining actual attendance.
  SELECT p.id,p.branch_id,date_trunc('week',s.service_date::timestamp)::date week
  FROM population p JOIN public.attendance_records a ON a.member_id=p.id AND a.attendance_status='present'
   JOIN public.services s ON s.id=a.service_id AND s.status='completed'
  WHERE s.service_date>=p.monitoring_week AND s.service_date<date_trunc('week',p_today::timestamp)::date
 ), last_present AS (
  SELECT a.id,max(a.week) week FROM physical_weeks a
   JOIN home_weeks w ON w.branch_id=a.branch_id AND w.week=a.week
  GROUP BY a.id
 ), excused_weeks AS (
  SELECT DISTINCT p.id,date_trunc('week',s.service_date::timestamp)::date week
  FROM population p JOIN public.attendance_records a ON a.member_id=p.id AND a.attendance_status='excused'
   JOIN public.services s ON s.id=a.service_id AND s.status='completed' AND s.church_branch_id=p.branch_id
  WHERE s.service_date>=p.registered AND s.service_date<date_trunc('week',p_today::timestamp)::date
 ), streaks AS (
  SELECT p.id,p.branch_id,p.registered,p.threshold,
   count(w.week) FILTER(WHERE e.id IS NULL) streak
  FROM population p LEFT JOIN last_present l ON l.id=p.id
   LEFT JOIN home_weeks w ON w.branch_id=p.branch_id AND w.week>=p.monitoring_week
    AND (l.week IS NULL OR w.week>l.week)
   LEFT JOIN excused_weeks e ON e.id=p.id AND e.week=w.week
  GROUP BY p.id,p.branch_id,p.registered,p.threshold
 ), totals AS (
  SELECT branch_id AS "branchId",count(*) AS "monitoredMembers",
   count(*) FILTER(WHERE registered IS NOT NULL) AS "calculableMembers",
   count(*) FILTER(WHERE registered IS NOT NULL AND streak>=threshold) AS "needsFollowUpMembers",
   count(*) FILTER(WHERE registered IS NOT NULL AND streak<threshold) AS "monitoringMembers",
   count(*) FILTER(WHERE registered IS NULL) AS "unknownMembers",
   100.0*count(*) FILTER(WHERE registered IS NOT NULL AND streak>=threshold)
    /nullif(count(*) FILTER(WHERE registered IS NOT NULL),0) AS "needsFollowUpPercent",
   avg(streak) FILTER(WHERE registered IS NOT NULL) AS "averageConsecutiveAbsentWeeks",
   count(*) FILTER(WHERE registered IS NOT NULL AND streak=threshold-1) AS "approachingFollowUpThreshold"
  FROM streaks GROUP BY GROUPING SETS((branch_id),())
 ) SELECT jsonb_agg(to_jsonb(t) ORDER BY "branchId" NULLS FIRST) INTO result FROM totals t;
 RETURN result;
END; $$;
REVOKE ALL ON FUNCTION public.get_report_monitoring_totals(uuid,uuid[],date) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.get_report_monitoring_totals(uuid,uuid[],date) TO service_role;
COMMIT;
