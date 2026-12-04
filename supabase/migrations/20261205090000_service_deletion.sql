BEGIN;

INSERT INTO public.permissions (key, name, description, is_active)
VALUES ('services.delete', 'Delete services', 'Permanently delete services that have no attendance or linked contributions.', true)
ON CONFLICT (key) DO NOTHING;

INSERT INTO public.role_permissions (role_id, permission_id)
SELECT roles.id, permissions.id
FROM public.roles CROSS JOIN public.permissions
WHERE roles.key = 'system_admin' AND permissions.key = 'services.delete'
ON CONFLICT DO NOTHING;

-- Attendance already uses RESTRICT. Apply the same protection to contributions
-- so a concurrent write cannot lose its service link when deletion wins the race.
ALTER TABLE public.financial_contributions
  DROP CONSTRAINT financial_contributions_service_id_fkey,
  ADD CONSTRAINT financial_contributions_service_id_fkey
    FOREIGN KEY (service_id) REFERENCES public.services (id) ON DELETE RESTRICT;

COMMIT;
