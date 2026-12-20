# Temporary record-date filter

Set `NEXT_PUBLIC_UPC_RECORDS_THROUGH=2026-10-31` in the app environment and restart development or rebuild/redeploy production. The public value is compiled into client code, so a production environment change alone does not update an existing build.

The temporary setting is currently disabled in the local `.env.local` and the committed build configuration `.env.production`. Normal live views include records after October 31, 2026 and later migration events. A hosting-provider variable with the same name takes precedence over the file.

To restore normal views, clear that variable in `.env.local`, `.env.production` and any hosting-provider override, then restart/rebuild again. No database restoration is required: this feature does not delete, update or move database records, disable triggers, or change current branch assignments.

While enabled:

- The portal labels its view with the inclusive cutoff date in Asia/Manila.
- Member registrations use `created_at`. Services use `service_date`; attendance uses the linked service date; baptisms use `baptism_date`; contributions use `contribution_date`; follow-up attempts use `follow_up_date`; movements and status history use `recorded_at`. Undated baptisms remain visible.
- Server-side list filters run before counts, pagination and exports. Reporting presets end at the cutoff; custom ranges crossing it are shortened, while ranges starting later are rejected. Comparison periods use the resulting range.
- The post-cutoff rebalance movements disappear from migration lists and analytics. Earlier movements remain; members retain their current branches.
- Membership reporting uses the filtered registration population. Monitoring uses the cutoff as its reference date and removes later registrations from its population. The database monitoring function assigns those registrations zero eligible weeks and zero absence streak, so their zero-streak contribution is removed from the aggregate counts and denominator.
- Opening the follow-up queue does not synchronize/write current cases. Historical inactivity reads do not reconcile current signals. Existing cases are filtered by opening date.
- AI generation receives the filtered analytics and cutoff reference date. Saved AI documents are visible only when their stored reporting end date and reference date are both on or before the cutoff. Missing context does not qualify.

This is a date-filtered view, not a reconstructed historical database snapshot. Current member statuses, archives, departments, branch assignments, branch settings and other current attributes are retained; case state is also current. Account authentication, authorization, configuration and audit logging continue normally. New writes made explicitly through the application remain normal writes; use the view for browsing/screenshots. The filter is a presentation feature, not a security boundary or a provenance/authenticity check.

Local configuration does not change an already-deployed hosted app. Its build must contain these code changes and the same variable before it displays the cutoff.
