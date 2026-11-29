# Performance optimization report

Date: 2026-11-29, Asia/Manila. Starting revision: `62e3929`.

## Executive assessment

The implementation measurably reduces dashboard database work, large-list
transfer/rendering, repeated request metadata reads, background rerenders and
attendance lock contention. Functional, authorization and transaction tests
pass. **The overall workload requirement is not yet validated.** Twenty-reader
and fifty-writer workloads passed separately in the isolated environment;
fifty readers exceeded latency budgets despite zero application errors.
Hundred-reader, required mixed and sustained target workloads have not passed
their prerequisite gates and are unverified. The user authorized production release on 2026-11-29. All four database
migrations are applied with counts/reference data preserved; application
revision `5550bf7` is live and verified. See PROGRESS.md for the release ledger.

## Confirmed findings and changes

| Severity | Evidence and cause | Implementation | Verification |
|---|---|---|---|
| P1 | Monitoring downloaded ~337 KB of member summaries although Dashboard needs eight totals; computed unused attendance/rate detail and spilled temporary work | New `get_report_monitoring_totals`; narrow materialized physical-week stream, grouped branch/global totals; original member-history RPC retained | Full calculator parity on 293,163 attendance rows, long absence streaks, foreign attendance, home excuses, null/future/partial-week registration, actor/role/scope checks |
| P1 | Reports repeated service denominators and physical-attendance aggregates over the same history | `get_reports_analytics` separates small service counts from reused physical rollups | Complete DTO parity across five scope/date/grouping cases; 16 PostgreSQL assertions, including duplicates, zero-attendance Services and exact money |
| P1 | Every check-in exclusively locked its Service, serializing unrelated members | Attendance trigger uses `FOR SHARE`; completion/cancellation still require conflicting locks | Nine real-session checks: unrelated member concurrency, unique duplicate protection, completion, queued scan, cancellation, archival and execution grants |
| P1 | Contributions sent 16,283 records (~7.7 MB), constructed all rows before pagination and repeatedly allocated formatters | Ten-record server page, actor-checked receiving-branch RPC, complete filtered summaries/comparison/trend/breakdown; reusable currency/date formatters | PostgreSQL numeric/global sorting, all pages, historical foreign/archived identity, scope denial, empty ranges and exact summaries; URL restoration and bounded-render tests |
| P1 | Security polling refreshed entire idle pages every 30 seconds | Keep 30-second revocation verification; Dashboard data refresh at 120 seconds, live Services/Attendance at 30 seconds, other lists on focus/restore/navigation | Runtime scheduling, deferred refresh during visible loading and retry tests |
| P2 | Permissions, scope and identity repeated role/profile queries within a render | Shared active-account/role reads using request-local React cache; independent layout reads start together | Current actor, archived account, permission changes and new-request regression tests; no persisted authorization cache |
| P2 | A stalled session fetch could hold `inFlight` indefinitely | Ten-second abort, visible interruption/retry; sanitized portal error boundary | Timeout/recovery tests and integrated build |
| P2 | Services allocated date/time formatters twice per record, including records outside the visible page | Shared `lib/service-formatting.ts`; report date/number formatters also reused | 828-row SSR benchmark and existing Services/Attendance/report tests |
| P1 validation defect | Previous k6 script signed in every iteration and defaulted to production | Session per VU, persistent independent cookie jars, scoped accounts, local-backend marker, semantic response checks and real QR Server Action writes | Authentication/read/write smokes, guarded load tests and database reconciliation |

## Measurements

These are distinct experiments, not interchangeable p95 measurements.

| Metric | Before | After | Change | Evidence |
|---|---:|---:|---:|---|
| Monitoring scoped SELECT, warm median of three | 694 ms | 345 ms | ~50% faster | Isolated PostgreSQL, same representative history |
| Full monitoring function, both branches | 730 ms | 384 ms | ~47% faster | Final full-schema parity test; single observations |
| Monitoring payload | ~337 KB | 850 B | >99% smaller | Same full-schema test |
| Full-history attendance aggregate, warm median of three | 1,006 ms | 717 ms | ~29% faster | Complete DTO parity |
| Attendance aggregate temporary read blocks | 10,568 | 5,646 | ~47% fewer | EXPLAIN ANALYZE |
| Contribution formatting/SSR, 16,283 rows | 3,687 ms | 742 ms | ~80% faster | Formatter-only improvement, before server paging |
| Contribution records DTO → full paged RPC result | 7,701,096 B | 11,043 B | >99% smaller | Full-history scope; latter includes ten records and summaries |
| Paged contribution RPC, full history | Unavailable | 111–122 ms | Not a p95 comparison | Three local HTTP samples, 16,283 matching records |
| Services SSR, 828 rows, median of three | 219 ms | 56 ms | ~74% faster | Identical synthetic props |
| Unrelated check-in while first transaction is held | 552 ms lock timeout | 53 ms commit | Removes parent-row serialization | Controlled two-session test, not aggregate capacity |
| 50-reader ordinary-read p95, formatter comparison | 3,440 ms | 2,226 ms | ~35% lower, still fails | Separate 30-second unprofiled HTTP runs |
| 50-reader throughput, formatter comparison | 13.54 req/s | 19.08 req/s | ~41% higher | Same workload distribution/think time |

Low-volume production baseline before these migrations: monitoring 1,433–3,988
ms, 30-day range RPC 452–770 ms, full-history RPC 2,301–2,988 ms (three samples
each). Read-only scoped production plans showed 4,029 ms monitoring and 2,261 ms
full-history aggregate with temporary I/O. These are not a production load
baseline or post-deployment comparison.

## Load method and limits

The separate Supabase stack uses API/DB ports 55421/55422; the built application
uses 3340. The ordinary development stack on 54321/54322 and its records/env
files were preserved. Initial fixtures contain 750 members, 293,163 attendance
records, 16,283 contributions, 1,117 baptisms and 828 Services. Each write run
adds fresh isolated ongoing Services. Forty dedicated accounts represent scoped
readers and ushers; larger tiers reuse identities with independent sessions.

Readers rotate evenly through Dashboard, Members, Services, Attendance and the
session endpoint. Writers use the existing QR check-in Server Action with
unique Service/member pairs. Thinking time is 1–1.5 seconds. Authentication is
once per VU and measured separately. Checks reject redirects, streamed error
pages and duplicate write outcomes. Therefore VU count is not requests per
second or simultaneous database queries.

Docker reports 16 CPUs and ~7.64 GiB available memory. The production-mode Next
server is a Windows Node process, not a simulation of Vercel autoscaling. A
diagnostic CPU profile at fifty readers showed substantial Node execution,
serialization/rendering, network work and garbage collection; no single new
query alone explains all remaining latency. During a writer run, isolated DB
memory was ~393 MiB; REST ~107 MiB, Auth ~23 MiB, Kong ~175 MiB. These are point
samples, not peaks or evidence of production headroom. No connection-limit,
deadlock or memory-exhaustion failure was observed in the executed runs.

| Scenario | Readers | Writers | p95 | Application failures | Result |
|---|---:|---:|---|---:|---|
| read-10 | 10 | 0 | 319 ms / 472 ms Dashboard | 0% | Passed |
| read-20 | 20 | 0 | 359 ms / 548 ms Dashboard | 0% | Passed |
| read-50, final | 50 | 0 | 2,444 ms / 2,299 ms Dashboard | 0% | Failed ordinary reads; Dashboard passed |
| write-10 | 0 | 10 | 164 ms | 0% | Passed |
| write-20 | 0 | 20 | 291 ms | 0% | Passed |
| write-50 | 0 | 50 | 1,034 ms | 0% | Passed |
| Required readers | 100 | 0 | Not run | Not run | Untested; prerequisite failed |
| Required mixed | 100 | 20 / 50 | Not run | Not run | Untested; prerequisite failed |
| Sustained target | 100 | 20 | Not run | Not run | Untested; prerequisite failed |

Ordinary-read p95 excludes Dashboard and authentication. Reader-10/50 and
writer runs lasted 30 seconds; final reader-20 lasted 60 seconds. All tested
authentication failures were zero. Smokes establish correctness only.

| Scenario / metric | Count | req/s | p50 ms | p90 ms | p95 ms | p99 ms |
|---|---:|---:|---:|---:|---:|---:|
| read-10 / ordinary reads | 207 | 6.60 | 142 | 286 | 319 | 481 |
| read-10 / Dashboard | 207 | 6.60 | 283 | 457 | 472 | 649 |
| read-20 / ordinary reads | 797 | 12.98 | 149 | 287 | 359 | 582 |
| read-20 / Dashboard | 797 | 12.98 | 367 | 511 | 548 | 801 |
| read-50, final / ordinary reads | 553 | 17.08 | 1269 | 2101 | 2444 | 2865 |
| read-50, final / Dashboard | 553 | 17.08 | 1694 | 2160 | 2299 | 2421 |
| write-10 / writes | 223 | 7.09 | 90 | 125 | 164 | 202 |
| write-20 / writes | 434 | 13.84 | 106 | 179 | 291 | 435 |
| write-50 / writes | 887 | 27.95 | 429 | 756 | 1034 | 1467 |

Count/throughput are total application operations per scenario, not the
individual metric sample count. All executed operations succeeded semantically.
Writer integrity reconciliation: 223/434/887 newly recorded rows for the
10/20/50-writer runs, exactly matching outcomes; zero duplicate pairs, invalid
status/method/recorder fields or unauthorized receiving branches.

An additional profiled fifty-reader diagnostic also failed latency (619 reads,
19.41 req/s, ordinary p95 2,478 ms, Dashboard p95 2,873 ms); it is not mixed
with the unprofiled comparison. Final twenty-reader per-page p95: Members
308 ms, Services 301 ms, Attendance 457 ms, session 228 ms. No mixed or
sustained workload should be described as passing.


## Correctness, security and implementation risk

Service-only SQL functions keep explicit actor/permission/branch checks and a
fixed search path. No browser RPC grants were added. Financial/baptism history
continues to use the receiving/stored branch, independent of current home
branch, status or archival. Exact contribution totals remain decimal strings;
page size does not limit card totals. SQL sorting is deterministic with an ID
tie-breaker; PostgreSQL collation can differ slightly from browser Intl sorting
for accented names, while last-name/numeric/direction semantics are retained.

Dashboard totals do not substitute current data for unavailable historical
status. Monitoring retains the existing current-state semantics. No new
indexes, summary tables, workers, paid services or persistent cross-user caches
were introduced. The slower correlated-EXISTS monitoring prototype was rejected;
ordinary aggregation and narrower transfer solved the measured issue more
simply. Offset pagination is bounded at ten displayed records and runs over
the measured contribution dataset; keyset complexity was not justified.

Dashboard data edited elsewhere may take two minutes to appear in a focused
idle tab. Own-write invalidation remains in place, while account/permission
revocation is still checked every 30 seconds. Lists refresh on user intent.
Private request/UI data is never stored in a new shared authorization cache.
AI generation remains explicit, with the existing provider timeout, no automatic
retry storm and failure isolation; no paid provider calls were added to load
tests or ordinary Dashboard rendering.

## Validation and browser observations

- Full Node suite: 590 passed, 15 optional environment-dependent skips, zero
  failures. Formatting follow-up: 53 relevant tests passed. Final request-context
  follow-up: 18 relevant tests passed; duplicate identity branch lookup removed.
- Broad PostgreSQL invocation: 65 passed, one Service-completion suite skipped
  because it uses a separate environment key; that suite then ran separately
  with all ten assertions passing. No skips are counted as successful evidence.
- TypeScript and final ESLint pass; final lint has zero warnings/errors.
  Integrated production-mode build passes with Cache Components and Suspense
  boundaries intact, without cache-fill timeout.
- Headless Chromium, desktop 1440 px and mobile 390 px: protected Dashboard,
  Members, Services and Contributions; contribution surname search, pagination,
  tri-state sort, branch/All switch with retained search, and mobile overflow
  checks passed with zero page errors.

One observed browser run reported readiness (including a deliberate 400 ms
settling wait) of Dashboard 1,391 ms, Members 858 ms, Services 783 ms and
Contributions 860 ms. Observed LCP was 888/404/376/384 ms; CLS approximately
0.000025/0/0/0. These four local observations are not field p75, do not measure
INP, and do not establish warm client-navigation or cached-response budgets.
The final branch-context reuse passed its focused checks, the production build
and the same browser workflows. Its fifty-reader recheck is the final scenario
shown above (553 successful operations, zero failures). The earlier formatter
comparison remains separately labeled; subsequent write fixtures added Services
and attendance rows, so the final run is not a controlled measurement of the
branch-lookup speedup alone.

## Deployment and rollback

1. Deploy the four versioned migrations, in order, using the normal Supabase
   migration workflow: `20261129090000`, `20261129100000`, `20261129101000`,
   `20261129102000`. They change functions, not operational records. Apply
   migrations before releasing code that calls the new RPCs. Verify service-only
   grants and function availability in staging first.
2. Release the application via the existing GitHub/Vercel workflow. No new
   production environment variable is required. Keep `ENABLE_LOAD_TEST_AUTH`
   false/unset and `LOAD_TEST_ISOLATED` unset in production; remove test secrets
   and allowlists. Verify the disabled auth endpoint returns 404.
3. Check ordinary login, each staff role, selected/All branches, Dashboard ranges,
   contribution search/sort/page/summary, member histories and QR/manual
   attendance completion. Use low-volume production checks only.
4. Observe actual Vercel duration/memory/cold starts and Supabase CPU/connections/
   I/O before declaring production budgets met. Deployment region alignment and
   field Core Web Vitals are not verified by local testing.

Rollback the app first to `62e3929` if needed; old monitoring and list-read paths
remain available. New RPCs may remain unused until a planned cleanup. Restore
the previous `get_reports_analytics` definition from
`20261106100000_attendance_lifecycle.sql` and the previous attendance trigger
definition from `20261126090000_historical_imports.sql` in a new reviewed
forward migration if SQL rollback is required. Do not rerun whole older
migrations or reset/reseed production. No record-data rollback is required.

## Remaining work

**Required:** resolve or establish the infrastructure boundary for the remaining
reader latency, then repeat fifty/hundred-reader and required mixed gates;
perform sustained validation only after prerequisite workloads pass. Verify
production post-deployment timings and browser/field p75 LCP, INP and CLS.
Warm navigation and the cached-response budget must remain unverified until
representatively measured. Local browser observations are not field metrics.

No Level 3 architecture or paid upgrade is proposed or approved. Further work
should use per-page CPU/network/response-size measurements on the intended
deployment environment before adding caches, changing infrastructure or
rewriting components. The present evidence supports the implemented narrow
fixes, but does not justify claiming the full system capacity target is met.

Temporary isolated app and its four test containers were stopped after validation;
fixtures and artifacts were retained. Private test-auth flags were disabled.
The ordinary development stack was left running.

## Production release verification (2026-11-29)

Application revision `5550bf7` was pushed to GitHub master; Vercel reported
success and the live application passed real-login and protected-page checks.
The four SQL migrations were applied atomically with ledger entries, before
the app release. Operational counts/reference data were preserved and browser
RPC grants remain closed. Monitoring aggregate totals matched the previous
calculation on actual production data. Contribution filtering/sorting and its
bounded page passed in the browser. No browser runtime errors were observed.
An unauthenticated load-test-login POST returned 404; local test flags/credentials
were not published as hosting configuration.

Single low-volume RPC observations: old monitoring 5,064 ms / 337,584 B;
new totals 2,913 ms / 837 B; 30-day analytics 1,274 ms; full-history contribution
page 2,457 ms / 11,470 B. These overlapped browser verification and are not
controlled speedup or p95 measurements. In a quiet follow-up browser run,
login-through-Dashboard took 8,052 ms, Members 1,036 ms, Services 895 ms,
Contributions 842 ms, and a Dashboard revisit 1,579 ms. The initial login while
RPC checks ran took 16,442 ms. First-load latency remains an open concern; this
release does not certify the overall performance targets.

No production domain records were created for testing and no production load
test was run. Function rollback definitions and detailed deployment receipts
are retained privately. The application code revision above is followed by a
separate documentation commit recording verification.
