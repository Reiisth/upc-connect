const test = require('node:test');
const assert = require('node:assert/strict');
const { createClient } = require('@supabase/supabase-js');
const { loadTypeScript } = require('./helpers/load-typescript.cjs');
const globals = { Request, Response, Headers, fetch };
const dates = loadTypeScript('lib/analytics/date-range.ts');
const filter = loadTypeScript('lib/supabase/cutoff-fetch.ts', {}, globals);
const analytics = loadTypeScript('lib/analytics/cutoff.ts');

async function enabled(run) {
  const before = process.env.NEXT_PUBLIC_UPC_RECORDS_THROUGH;
  process.env.NEXT_PUBLIC_UPC_RECORDS_THROUGH = '2026-10-31';
  try { await run(); } finally {
    if (before === undefined) delete process.env.NEXT_PUBLIC_UPC_RECORDS_THROUGH;
    else process.env.NEXT_PUBLIC_UPC_RECORDS_THROUGH = before;
  }
}

test('cutoff presets, custom comparisons, and Manila end boundary agree', async () => enabled(async () => {
  assert.equal(dates.analyticsToday(new Date('2026-12-16T00:00:00Z')), '2026-10-31');
  assert.equal(dates.analyticsToday(new Date('2026-10-30T15:59:59Z')), '2026-10-30');
  assert.deepEqual(JSON.parse(JSON.stringify(dates.resolveAnalyticsDateRange({ preset: 'last_30_days' }, '2026-12-16'))),
    { from: '2026-10-02', to: '2026-10-31', timeZone: 'Asia/Manila' });
  assert.equal(dates.resolveAnalyticsDateRange({ preset: 'custom', from: '2023-01-01', to: '2026-12-16' }).to, '2026-10-31');
  assert.equal(dates.resolveAnalyticsDateRange({ preset: 'custom', from: '2026-09-01', to: '2026-09-30' }).to, '2026-09-30');
  assert.throws(() => dates.resolveAnalyticsDateRange({ preset: 'custom', from: '2026-11-01', to: '2026-12-16' }), /on or before/);
  const members = new URL(filter.cutoffReadUrl('https://example.com/rest/v1/members?select=id&church_branch_id=eq.a'));
  assert.equal(members.searchParams.get('created_at'), 'lt.2026-10-31T16:00:00.000Z');
  assert.equal(members.searchParams.get('church_branch_id'), 'eq.a');
}));

test('real Supabase count and pagination requests filter attendance by service date, not insertion time', async () => enabled(async () => {
  const calls = [];
  const admin = createClient('https://example.com', 'test-key', {
    auth: { persistSession: false, autoRefreshToken: false },
    global: { fetch: filter.withRecordsCutoff(async (input, init) => {
      calls.push({ url: new URL(String(input)), init });
      return new Response(init.method === 'HEAD' ? null : '[]', { headers: { 'Content-Range': '0-0/287171', 'Content-Type': 'application/json' } });
    }) },
  });
  const result = await admin.from('attendance_records').select('id', { count: 'exact', head: true }).in('service_id', ['a', 'b']);
  assert.equal(result.error, null);
  assert.equal(result.count, 287171);
  await admin.from('attendance_records').select('id,service:services!inner(name,service_date)').order('id').range(500, 999);
  for (const { url } of calls) {
    assert.equal(url.searchParams.get('cutoff_service.service_date'), 'lte.2026-10-31');
    assert.ok(url.searchParams.get('select').includes('cutoff_service:services!inner(service_date)'));
    assert.equal(url.searchParams.has('created_at'), false);
  }
  assert.equal(calls[0].url.searchParams.get('service_id'), 'in.(a,b)');
  assert.equal(calls[1].url.searchParams.get('offset'), '500');
  assert.equal(calls[1].url.searchParams.get('limit'), '500');
}));

test('migration spike and later AI context are excluded, unknown baptism dates are retained', async () => enabled(async () => {
  const base = 'https://example.com/rest/v1/';
  const migration = new URL(filter.cutoffReadUrl(base + 'member_migrations?recorded_at=gte.2023-01-01&or=(from_branch_id.eq.a,to_branch_id.eq.a)'));
  assert.deepEqual(migration.searchParams.getAll('recorded_at'), ['gte.2023-01-01', 'lt.2026-10-31T16:00:00.000Z']);
  assert.equal(migration.searchParams.get('or'), '(from_branch_id.eq.a,to_branch_id.eq.a)');
  const baptism = new URL(filter.cutoffReadUrl(base + 'baptism_records?and=(baptism_type.eq.water)'));
  assert.ok(baptism.searchParams.getAll('and').includes('(or(baptism_date.is.null,baptism_date.lte.2026-10-31))'));
  const saved = new URL(filter.cutoffReadUrl(base + 'ai_report_documents?created_by=eq.actor'));
  assert.equal(saved.searchParams.get('result->reportingContext->dateRange->>to'), 'lte.2026-10-31');
  assert.equal(saved.searchParams.get('result->reportingContext->>asOfDate'), 'lte.2026-10-31');
}));

test('mutation, RPC and authentication requests remain intact; clearing config restores reads', async () => enabled(async () => {
  const urls = ['https://example.com/rest/v1/members?id=eq.a', 'https://example.com/auth/v1/user', 'https://example.com/rest/v1/rpc/change_member_membership'];
  for (const method of ['POST', 'PATCH', 'PUT', 'DELETE']) for (const url of urls) assert.equal(filter.cutoffReadUrl(url, method), url);
  assert.equal(filter.cutoffReadUrl(urls[1]), urls[1]);
  const request = new Request(urls[0], { method: 'PATCH', headers: { 'x-upc-actor': 'actor' }, body: '{"member_status":"active"}' });
  await filter.withRecordsCutoff(async (input) => { assert.equal(input, request); assert.equal(input.headers.get('x-upc-actor'), 'actor'); return new Response('{}'); })(request);
  delete process.env.NEXT_PUBLIC_UPC_RECORDS_THROUGH;
  assert.equal(filter.cutoffReadUrl(urls[0]), urls[0]);
  assert.equal(dates.analyticsToday(new Date('2026-12-16T00:00:00Z')), '2026-12-16');
}));

test('cutoff membership preserves branch assignments and groups filtered registrations in Manila', () => {
  const members = [
    { id: 'a', church_branch_id: 'current-branch', created_at: '2026-10-30T16:00:00Z', is_archived: false, member_status: 'inactive', first_attendance_date: '2026-10-31' },
    { id: 'b', church_branch_id: 'other', created_at: '2023-01-01T00:00:00Z', is_archived: true, member_status: 'active', first_attendance_date: null },
  ];
  const result = analytics.cutoffMembership(members, ['current-branch', 'other'], { from: '2026-10-01', to: '2026-10-31' }, 'week');
  const total = result.membership.find(row => row.branchId === null);
  assert.equal(total.nonArchivedMembers, 1); assert.equal(total.archivedMembers, 1);
  assert.equal(total.recordsAddedInRange, 1); assert.equal(total.firstAttendancesInRange, 1);
  assert.equal(result.membershipTrend.find(row => row.branchId === 'current-branch').periodStart, '2026-10-26');
  assert.equal(result.membership.find(row => row.branchId === 'current-branch').nonArchivedMembers, 1);
});

test('monitoring removes only later zero-streak registrations, preserving absences and unknowns', () => {
  const total = { branchId: null, monitoredMembers: 5, calculableMembers: 4, monitoringMembers: 3, needsFollowUpMembers: 1,
    unknownMembers: 1, needsFollowUpPercent: 25, averageConsecutiveAbsentWeeks: 1.5, approachingFollowUpThreshold: 1 };
  const result = analytics.cutoffMonitoring([total], [
    { church_branch_id: 'a', is_archived: false }, { church_branch_id: 'b', is_archived: false }, { church_branch_id: 'a', is_archived: true },
  ], new Map([['a', 1], ['b', 3]]))[0];
  assert.equal(result.monitoredMembers, 3); assert.equal(result.calculableMembers, 2);
  assert.equal(result.needsFollowUpMembers, 1); assert.equal(result.unknownMembers, 1);
  assert.equal(result.needsFollowUpPercent, 50); assert.equal(result.averageConsecutiveAbsentWeeks, 3);
  assert.equal(result.approachingFollowUpThreshold, 0);
  const empty = analytics.cutoffMonitoring([{ ...total, monitoredMembers: 1, calculableMembers: 1, monitoringMembers: 1, needsFollowUpMembers: 0, unknownMembers: 0, averageConsecutiveAbsentWeeks: 0, approachingFollowUpThreshold: 0 }],
    [{ church_branch_id: 'b', is_archived: false }], new Map([['b', 3]]))[0];
  assert.equal(empty.calculableMembers, 0); assert.equal(empty.needsFollowUpPercent, null); assert.equal(empty.averageConsecutiveAbsentWeeks, null);
});
