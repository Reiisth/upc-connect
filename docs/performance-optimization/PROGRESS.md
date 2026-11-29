# Performance and reliability initiative

Updated: 2026-11-29 (Asia/Manila). Starting revision: `62e3929`.

## Scope and safeguards

Implement measured improvements within Next.js, Supabase, PostgreSQL and Vercel.
No production resets, synthetic writes, disruptive load tests, infrastructure
purchases, external caching services or authorization redesigns. Progressive
write/mixed tests use a separate local environment and synthetic records.
Existing development data and environment files remain untouched.

## Targets and evidence rules

Initial p95 budgets: ordinary reads 1,500 ms; writes 2,000 ms; dashboard data
2,500 ms; cached responses 500 ms; request failures below 1%. Browser targets:
p75 LCP 2.5 s, INP 200 ms and CLS 0.1. Workload targets: 100 readers, 20–50
writers, and mixed 100+20/50. These are goals, not established capacity.
Report server/data latency separately from full browser readiness. A small
single-user sample is not a p95 load result or field Core Web Vitals evidence.

## Prior measured baseline (2026-11-28)

These are previously executed single-user production checks, not new load tests:

| Operation | Measurement | Evidence / limitation |
|---|---:|---|
| Dashboard comparison data, before SQL monitoring | ~42 s | Earlier recorded benchmark; raw participation download |
| Dashboard comparison data, current starting code | 4.86 s | Sequential monitoring then range RPCs; 750 members |
| Browser dashboard reload | 4.26 s | One live browser run; not p95 |
| Browser four-year date filter | 7.23 s | One live browser run; not p95 |
| Browser branch switch to Bauan / All | 4.52 / 5.50 s | One live browser run; no runtime errors |
| SQL monitoring parity fixture | ~0.8 s | Isolated PostgreSQL; 293,163 attendance records |

The production fixture includes 750 members, 293,163 attendance records,
16,283 contributions, 1,117 baptisms and 828 services. Fresh counts and
representative local measurements will be recorded before further major changes.

## Findings in progress

| Priority | Finding | Evidence | Action / status |
|---|---|---|---|
| P1 | Idle security checks also refresh entire dashboard/list pages | 30 s interval in `PortalRuntime`; 100 visible idle sessions imply up to 200 full rerenders/minute, before user interactions | Separate security checks from stale-data refresh; preserve live attendance needs and document freshness |
| P1 | Attendance guard serializes different members on one service | `guard_attendance_finalization` locks parent service `FOR UPDATE` for every insert/update | Verify shared locking against finalization, cancellation, archival and duplicate races |
| P1 | Existing load test authenticates every iteration and defaults to production | `tests/load/authenticated.js`; authentication failures can dominate unrelated page results | Replace with session-based isolated workloads and explicit target guards |
| P1 | Dashboard range aggregates remain expensive | Prior 3 s full-range RPC; four repeated attendance rollups over the same physical pairs | Collect plans; test narrower ordinary SQL changes before considering caches/precomputation |
| P2 | Shared layout repeats role/profile reads and has avoidable waterfall | Auth, permissions, branch scope and identity separately read related metadata | Consolidate only within the same request, with permission regression tests |
| P2 | A stalled security request prevents all subsequent verification | `inFlight` stays set until unbounded session fetch resolves | Bound request duration and expose retry/failure clearly |
| P2 | Contribution list sends and constructs thousands of client rows before pagination | 16,283 records; table receives all JSX children | Measure payload/render cost and preserve global sorting/filter semantics in any fix |

## Work ownership and current phases

- Root: database/dashboard plans, measured SQL improvements, integration and report.
- Navigation/reliability: session polling, request memoization, rendering/PWA audit.
- Write concurrency: narrow transaction/locking safeguards with real session tests.
- Load validation: repair existing k6 workloads; isolated Supabase/app environment;
  progressive read/write/mixed tests and integrity verification.

Implementation and isolated validation are complete for the documented fixes.
Production release was authorized on 2026-11-29. The four database migrations
are applied, and application revision `5550bf7` is live and verified.

## Current measured work (2026-11-29)

Low-volume production baseline, three sequential samples per operation:

| RPC | Observed range | Compact JSON bytes | Limitation |
|---|---:|---:|---|
| Current monitoring | 1,433–3,988 ms | 337,584 | Three samples; not p95 |
| Last 30 days | 452–770 ms | 16,792 | Three samples; not p95 |
| Full history | 2,301–2,988 ms | 227,106 | Three samples; not p95 |

Read-only scoped SQL plans also confirm temporary disk work in monitoring and
the repeated attendance aggregates. Production records have not been modified.

Implemented or in final verification:

- **Monitoring totals (Level 2)**: the dashboard previously downloaded 750
  member summaries although its assembly consumes only eight aggregate fields.
  `20261129100000_dashboard_monitoring_totals.sql` returns branch/global totals
  without computing unused last-attendance details or recent-rate windows.
  It counts completed eligible weeks since each member's last qualifying
  physical attendance, preserving foreign attendance, home excuses, unknown
  eligibility and absence streaks longer than eight weeks. A narrow materialized
  fact stream prevents planner expansion of population × calendar × services.
  Warm isolated SELECT plan median: 694→345 ms (three samples); JSON output
  ~337 KB→850 bytes. Final raw/member calculation parity and actor/branch/role tests pass.
  A full function run measured 730 -> 384 ms (both branches), 380 -> 236 ms
  (one branch), with 850/555-byte totals respectively. Earlier join and correlated
  EXISTS prototypes were measured and rejected (no improvement / ~5 s).
- **Attendance rollups (Level 2)**: `20261129101000_dashboard_attendance_rollups.sql`
  counts small service sets separately and reuses physical-member rollups.
  Full-history local median: 1,006→717 ms; temp reads 10,568→5,646 blocks.
  Five scope/date/grouping/empty-range cases matched the prior complete DTO;
  the 16 analytics PostgreSQL assertions pass, including duplicate physical
  pairs, unique members, zero-attendance services and exact monetary totals.
  No new index was justified by these plans.
- **Request metadata**: one active-account profile and one active-role metadata
  read now serve permissions, branch scope and identity within a request.
  The layout starts independent reads together. Tests cover other actors,
  archived accounts, changed permissions and fresh reads in new requests.
- **Browser reliability**: session verification has a bounded ten-second timeout
  and visible retry feedback. Security polling stays at 30 seconds; idle
  dashboards refresh data at 120 seconds, live attendance/services at 30 seconds,
  and other lists refresh on focus/restore/navigation. Refreshes defer during
  visible loading. External dashboard service-state edits can take up to two
  minutes in a continuously focused tab; own-write invalidation is unchanged.
- **Contribution formatting**: reuse static currency/date formatters. A synthetic
  16,283-row SSR median fell 3,687→742 ms, preserving exact money and table
  semantics. Its ~7.7 MB initial DTO was a confirmed bottleneck. The list now uses
  a bounded ten-record server page and one authorized RPC for complete filtered
  summaries/comparisons, date bounds and stable global sorting. PostgreSQL
  tests pass for historical foreign/archived identities, scope denial, money,
  all pages, empty results and sorting. URL restoration hides stale summaries
  until the requested page arrives and ignores superseded responses.
- **Attendance concurrency**: shared service-row locking passed nine real-session
  tests, including finalization and archival races. An unrelated scanner
  previously hit a 552 ms lock timeout; it now commits in 53 ms while the first
  transaction remains held. Do not infer write capacity
  from a lock-unit test alone.
- **Load validation**: a separate Supabase API/DB on 55421/55422 and production
  app on 3340 contain 312,141 synthetic domain rows and dedicated scoped accounts.
  Existing development ports 54321/54322 and environment files were left alone.
  Authentication smoke passed with SSR cookies and protected dashboard/member/
  service/attendance/session content. Initial dashboard HTTP response 593 ms;
  ordinary-read p95 ~206 ms over only four samples. These are smoke results,
  not capacity claims. The final-build smoke also passed (five application reads, zero failures).
  Final-build 30-second ten-reader test: 207 successful application reads,
  6.60 requests/s, ordinary-read p95 319 ms, Dashboard p95 472 ms, zero
  application/authentication failures. The final 60-second twenty-reader run passed: 797 successful reads,
  12.98 requests/s; ordinary p95 359 ms, Dashboard p95 548 ms. Fifty readers
  improved from 3,440/3,283 ms ordinary/Dashboard p95 to 2,226/2,740 ms,
  but still failed latency with zero application errors. Reader escalation
  stopped; 100 readers, required mixed and sustained targets are unverified.
  Writer tiers 10/20/50 passed with p95 164/291/1,034 ms; all 223/434/887
  recorded outcomes reconciled to stored rows, no duplicates/invalid/scope errors.

Raw query/render/load artifacts stay under ignored `supabase/.temp/`; published
documentation contains no credentials, tokens, confidential records or raw PII.

## Validation and deployment ledger

Passed: full Node suite (590 passed, 15 optional environment-dependent skips),
TypeScript, final lint (zero warnings/errors), integrated isolated production
build and focused frontend checks. Broad PostgreSQL suite: 65 passed, one skipped
finalization suite then run separately (all ten passed). This covers imports,
branch authorization, historical identities, migration/status history, analytics,
monitoring, exact summaries, scan races and Service completion.

Headless browser: Dashboard, Members, Services, Contributions loaded without
page errors; contribution search, pagination, tri-state sorting, global branch
switch/All and retained search passed; 390 px mobile had no document overflow.
Single-run observed readiness (including a 400 ms settling wait) was about
0.78-1.39 seconds. LCP/CLS were sampled for diagnosis only, not p75 field proof.

One final request cleanup reuses the shared resolved branch context for portal
identity, eliminating its duplicate assignment read without changing identity
fields. Its 18 request/identity/branch tests, TypeScript and lint pass; final
integrated build and browser recheck pass. Final fifty-reader recheck: 553
successful operations, zero failures, ordinary p95 2,444 ms (failed), Dashboard
p95 2,299 ms (passed). Reader capacity escalation remains stopped. Production migrations were released
on 2026-11-29; application revision `5550bf7` is live and verified.

Detailed findings, measurements, load tables, risks and deployment/rollback:
[REPORT.md](REPORT.md). Remaining required work is reader-capacity diagnosis and
50/100-reader + mixed/sustained validation on a representative environment,
production post-deployment measurements and field Core Web Vitals. The cached
response and warm-navigation budgets are not yet certified.

Level 3 changes: none proposed. The **overall initiative is not fully validated**;
passed separate reader/writer tiers must not be interpreted as passed mixed
capacity. Private query/render/load/browser artifacts remain ignored and contain
no published credentials or personal records.

Temporary isolated app and its four test containers were stopped after validation;
fixtures and artifacts were retained. Private test-auth flags were disabled.
The ordinary development stack was left running.

## Production release (2026-11-29)

User authorized publishing all changes. Applied migrations 20261129090000,
20261129100000, 20261129101000 and 20261129102000 together with their migration
ledger entries. Saved existing function definitions for rollback. Post-release
checks confirm unchanged operational/reference counts and closed browser RPC
execution grants. Existing production records remain intact.

Pre-push full regression suite: 590 passed, 15 environment-dependent skips,
zero failures. GitHub master received `5550bf7`; Vercel reported a successful production
deployment and live browser/RPC verification passed.
The higher reader-capacity and field-metric limitations remain unchanged.

Production verification completed on 2026-11-29:

- GitHub application commit: `5550bf7`; Vercel status: success.
- Real login and Dashboard, Members, Services, Contributions passed; contribution
  search/sort and bounded ten-record rendering passed with zero runtime errors.
- New production monitoring totals matched the previous per-member calculation;
  aggregate reports and contribution paging returned valid results.
- An unauthenticated POST to the load-test login route returned 404. No temporary
  local test flags or credentials were pushed to hosting configuration.
- Quiet follow-up observations: login through Dashboard 8.052 s; Members 1.036 s,
  Services 0.895 s, Contributions 0.842 s; Dashboard revisit 1.579 s. First login
  during parallel database verification was 16.442 s. These are single-run
  observations, not p95/field-capacity proof; first-load latency still needs work.
- All four migrations and their ledger entries are present. Operational counts
  and reference rows were unchanged by deployment; rollback definitions and
  verification receipts are retained privately.

Release documentation is committed separately from the application revision.
The original capacity/field-metric gaps remain open; no production load or
synthetic-domain-data test was performed.
