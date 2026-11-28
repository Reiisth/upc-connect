# Historical imports

Administration → Historical Imports accepts `.xlsx` and UTF-8 `.csv` files for
Members, Services, Attendance, Baptisms, and Contributions. Select the receiving
branch in the portal top bar. Each file contains one record type and at most
500 records / 2 MB. Excel templates include an optional Instructions worksheet;
all other nonempty worksheets must be removed before uploading.

## Administration workflow

1. Select one branch. Download the type's Excel or CSV template and Reference IDs.
2. Give the original dataset a stable **Source**, such as `legacy-register`.
3. Populate `external_id` with the original permanent record/receipt identifier.
   Store identifiers as text in Excel to preserve leading zeros.
4. Import Members and Services before their dependent records. `member_ref` and
   `service_ref` accept either a system UUID from Reference IDs or an external ID
   from a successful import of that entity using the same source and branch.
5. Preview the file. Review the record summaries, validation errors, and skips.
   Download the validation CSV to reconcile file row numbers if needed. Correct
   all errors and upload again. No partial/valid-rows-only import is supported.
6. Click **Import records** after a clean preview. The entire batch is one
   transaction. Preview expires after one hour. Re-preview the same source/file
   after an uncertain response: stable external IDs prevent duplicate writes.

Templates and the page's Columns disclosure describe the exact accepted columns.
Unknown columns, duplicate headers, multiple data sheets, formulas, malformed
dates, and oversized files are rejected. Dates are `YYYY-MM-DD` from 1900 through
today. Wall times are Asia/Manila. Check-in/end timestamps use
`YYYY-MM-DD HH:mm`; Excel date/time cells are supported. Blank unknown dates are
allowed only where the template says optional. Currency is kept as normalized
decimal text through validation and inserted into PostgreSQL NUMERIC.

## Record semantics

- Imports add new facts; they do not update profiles or replace existing facts.
  Members include registration identity and church fields, matching the management
  ownership boundary. Personal self-service fields and accounts are not imported.
- Member `registered_on` is optional. Blank values or an omitted column default to
  the Manila calendar date when the preview is created; the preview shows the
  effective date. Identical retries keep the original imported date. The resolved
  date becomes `created_at` at Manila midnight for the existing
  registration-based membership analytics. `member_status` is current status;
  importing does not invent past status transitions or migration events. Current
  status deltas continue to be recorded by the existing trigger at import time.
- Services must already have started and have status Completed or Cancelled.
  Optional `ended_at` must be known, after the start, and not in the future, and
  is allowed only on Completed services. Unknown ends remain NULL.
- Attendance requires a completed service in the selected branch. Existing member
  references may include archived or transferred people; the importer must have
  branch access for their current branch as well. No current roster is used to
  invent absent rows. Existing member/service attendance is never overwritten.
- Baptisms retain the supplied historical branch/date. Unknown dates stay NULL.
  The existing one-record-per-person-and-type uniqueness rule remains in force.
- Contributions retain the supplied accounting date and receiving branch, with
  Member / Visitor / Anonymous identity rules. Optional service links must refer
  to a completed service in that branch. Identical amounts on the same day can be
  legitimate separate receipts: the permanent `external_id` identifies retries.
- Exact full-name duplicates for Members and matching name/date/time/type Services
  are flagged for manual review; the importer never guesses matches by name.

## Access and integrity

`administration.import_data` is a new explicit permission, granted initially to
the active System Administrator role via migration. Other roles can receive it
through existing role permission management. This dedicated capability authorizes
all five historical import types; it does not grant permissions on the ordinary
live-entry pages. Active-account and branch checks run in the server action and again in the database transaction.
References downloads expose only minimal identifiers/names in the selected branch.

`historical_import_batches` records actor, source, branch, file hash, timestamps and
counts. Its staging payload is service-only and cleared on successful import.
An actor's unsuccessful previews older than one day are deleted when that actor
previews another file. Completed audit metadata is retained. Preview expiry is
an authorization/time limit, not a promise of immediate staging-data deletion.
`historical_import_keys` records branch/source/type/external ID, target ID and a
canonical payload fingerprint. An identical retry skips; reuse with different
values raises an error. Imports are serialized per branch, and batches are locked
to prevent repeated commits. Relationships, duplicates, dates, and permissions
are rechecked at commit; any error rolls back live records and mappings together.

The attendance trigger's ordinary lifecycle checks remain unchanged. Its narrowly
scoped historical path requires a locked batch in the private `committing` state,
matching actor and service branch, and a transaction-local batch flag set only
inside the service-role RPC. The flag is restored before returning. Anonymous and
authenticated clients cannot execute the RPC or access staging/mappings. RLS on
the existing operational tables is not broadened.

## Release and verification

Apply `supabase/migrations/20261126090000_historical_imports.sql` and
`supabase/migrations/20261126100000_historical_import_defaults.sql` before using the
feature in another environment. Both production database migrations were applied
and verified on November 26, 2026, including their ledger entries, tables, row security,
administrator permission, and service-only API function. Operational record
fingerprints were unchanged, and no import records were created. A targeted
function/permission backup and manual rollback script were saved privately before
the transaction. The defaults update also verified the replacement import function
and confirmed that live module permission grants were unchanged. This checkpoint
covers the database, not deployment of the web
application. Until storage exists in an environment, the page shows an unavailable
message and disables uploads. Regenerate
local database types using the repository's existing local Supabase workflow
after applying migrations to that stack.

The PostgreSQL integration test creates a disposable database, applies the actual
migration chain, then verifies all five types, read-only previews, retry/overwrite
handling, branch and permission denial, the ordinary attendance guard, and atomic
rollback after a later row fails. Run with `UPC_AUTHZ_TEST_PG_PORT` pointing to a
disposable local PostgreSQL server, as for the other repository database tests.
File tests exercise the real Excel/CSV reader and writer, date/time cells,
exact-money validation, formulas, malformed headers, and batch limits.

The dependency check for this change also flagged pre-existing Next.js 16.3.3
security advisories and existing tooling advisories. The framework was not
upgraded as part of this feature. ExcelJS's transitive UUID advisory is addressed
with the compatible `uuid: 11.1.1` override; review the remaining audit findings
before production deployment.
