# Completed service attendance and retention

Attendance calculations use completed services only. This applies to Present
counts, service denominators (including completed services with no check-ins),
dashboard charts and comparisons, member summary counts, analytics, eligible
inactivity weeks, follow-up detection, and the aggregates sent to AI reports.
Existing weekly eligibility, registration, cross-branch participation, and
Excused rules are unchanged. No historical membership denominator is invented.

Operational attendance screens still show live check-ins. Member history and
cancelled service details retain recorded entries, with a distinction between
recorded entries and completed attendance totals. Cancellation retains attendance
but excludes the service and its records from calculations.

## Permanent completion

Migration `20261216090000_protect_completed_services.sql` adds service row triggers
that reject deletion of completed services and transitions away from completed.
These guards apply to normal owner, authenticated, and service-role statements,
including cascading deletion. They do not rely on an end timestamp, so imported
and legacy completed services with null `ended_at` are protected too. Existing
branch and service-type parent foreign keys remain `ON DELETE RESTRICT`.

The delete server action rejects completed services and matches the read status
in the delete predicate. The UI hides completed-service deletion in list rows and
service details. The database guard remains authoritative if a concurrent
completion occurs. Ordinary metadata/count maintenance that does not reverse
completion is still permitted under the existing authorization rules.

Never-completed scheduled, ongoing, and cancelled services may still be deleted
with `services.delete` and branch access. Existing attendance cascades remain in
place. The existing contribution preservation trigger retains the financial
record, clears its service reference, and saves the deleted service name.
Visitor attendance code and behavior are unchanged by this work.

## Completion confirmation

The completion preview is authorized on the server and returns service name,
Manila service date, branch name, and member attendance counts. The confirmation
dialog shows the recorded member check-in count (Present), explains that completion
cannot be reverted or deleted, and describes automatic Absent records for eligible
members with no record. Zero Present check-ins produces a stronger warning that
the completed service still counts in members' attendance calculations. Counts
are recalculated by the existing completion transaction when confirmed; dismissing
the dialog performs no completion.

Service mutations invalidate attendance, inactivity, reports, and follow-up caches.

## Verification and deployment

`tests/completed-service-policy-postgres.test.cjs` exercises real PostgreSQL
analytics, monitoring, follow-up case creation, AI aggregate serialization,
legacy and current completion protection, restrictive parent references, an actual
cascade scenario, contribution preservation, and both completion/deletion race
orders. It uses disposable databases on `UPC_FINALIZATION_TEST_PG_PORT`.

Application tests cover completed-only dashboards and comparisons, member summary
counts with retained history, server rejection, hidden delete controls, preview
authorization, normal/zero-check-in confirmation, and failed/dismissed previews.

Migration `20261216090000_protect_completed_services.sql` was applied to the
deployed UPC Connect database on 16 December 2026 using the normal migration
process, before deploying the application safeguards. No seed data, roles, or
vault settings were included in that release.
