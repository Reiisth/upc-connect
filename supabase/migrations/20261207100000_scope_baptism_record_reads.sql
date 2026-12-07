BEGIN;

ALTER POLICY "Users with baptisms.view can view baptism records"
ON public.baptism_records
USING (
  public.has_permission('baptisms.view')
  AND public.has_branch_access(church_branch_id)
  AND CASE baptism_type
    WHEN 'water' THEN
      public.has_permission('baptisms.water.create')
      OR public.has_permission('baptisms.water.update')
      OR NOT (public.has_permission('baptisms.holy_ghost.create') OR public.has_permission('baptisms.holy_ghost.update'))
    WHEN 'holy_ghost' THEN
      public.has_permission('baptisms.holy_ghost.create')
      OR public.has_permission('baptisms.holy_ghost.update')
      OR NOT (public.has_permission('baptisms.water.create') OR public.has_permission('baptisms.water.update'))
    ELSE false
  END
);

COMMIT;
