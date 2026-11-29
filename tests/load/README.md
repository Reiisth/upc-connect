# Isolated authenticated load validation

Use a disposable local application and local Supabase backend. The scripts reject non-loopback targets (Docker host.docker.internal is accepted) and require the login response's isolated backend marker. A local app pointing at production cannot pass. Never seed or reset production or ordinary development data for these tests.

The login route is disabled by default. On the isolated app only, set ENABLE_LOAD_TEST_AUTH=true, LOAD_TEST_ISOLATED=true, LOAD_TEST_SECRET to a random server-only secret, and LOAD_TEST_EMAILS to comma-separated exact dedicated account emails. The legacy LOAD_TEST_EMAIL single-account option remains supported. The isolated marker requires an explicitly marked loopback Supabase URL. Never enable these flags on production. Protected pages/actions still enforce authentication, RBAC, branch scope and RLS.

Each VU signs in once with an independent persistent SSR cookie jar. Provision several scoped readers and ushers, rather than sharing a system administrator. Fixtures contain accounts [{kind,email,password,branchIds}] and secret. Writes also require memberIds, branch-keyed writeServices and the deployed build's recordQrAttendance Server Action ID. Generate fresh ongoing Services per write run to keep member/service pairs unique. Keep fixtures and passwords outside Git.

```powershell
k6 run -e BASE_URL=http://127.0.0.1:3340 -e FIXTURE_FILE=<private-file> -e LOAD_PROFILE=smoke tests/load/authenticated.js
k6 run -e BASE_URL=http://127.0.0.1:3340 -e FIXTURE_FILE=<private-file> -e LOAD_PROFILE=read-10 -e TEST_DURATION=30s tests/load/authenticated.js
```

Progressive gates: smoke, read-10, read-20, read-50, read-100; write-smoke, write-10, write-20, write-50; mixed-100-20, mixed-100-50; then sustained (five minutes by default). Review latency, failures, correctness, database integrity and host pressure after each gate. Stop escalation on failure. Do not claim unexecuted tiers as verified.

Readers rotate evenly through Dashboard, Members, Services, Attendance and the session endpoint. Checks require protected content and reject streamed Next.js errors, login and access-denied pages. /portal may use Next's streamed same-origin workspace redirect. Writers invoke the existing QR Server Action and require a newly recorded outcome, not a duplicate or generic HTTP 200. No test-only write endpoint exists. Thinking time defaults to 1-1.5 seconds.

JSON summaries include p50, p90, p95, p99, throughput, semantic checks, authentication failures and read/dashboard/write budgets. Verify actual database writes, duplicate pairs, unauthorized branches and invalid records independently after writes. HTTP latency does not establish browser readiness, INP or field Core Web Vitals. Local Docker results do not establish production capacity.

Stop the isolated app or remove its flags after testing; disabled POST must return 404. Do not log response bodies, cookies, credentials or tokens.
