const { test } = require('node:test');
const assert = require('node:assert/strict');
const { loadTypeScript } = require('./helpers/load-typescript.cjs');
const { calculateWeeklyInactivity } = require('../lib/inactivity/calculate.ts');
const { resolveAnalyticsDateRange, analyticsToday, validateAnalyticsGrouping } = loadTypeScript('lib/analytics/date-range.ts');
const { assembleAnalytics, emptyAnalyticsAggregates, summarizeInactivity } = loadTypeScript('lib/analytics/assemble.ts');
const today = '2026-10-29';

test('reporting presets and custom ranges use inclusive Manila dates', () => {
  const first = (preset) => resolveAnalyticsDateRange({ preset }, today).from;
  assert.equal(first('last_7_days'), '2026-10-23');
  assert.equal(first('last_30_days'), '2026-09-30');
  assert.equal(first('last_90_days'), '2026-08-01');
  assert.equal(first('past_year'), '2025-10-29');
  const leapYear = resolveAnalyticsDateRange({ preset: 'past_year' }, '2024-02-29');
  assert.equal(leapYear.from, '2023-02-28');
  assert.equal(leapYear.to, '2024-02-29');
  assert.equal(first('year_to_date'), '2026-01-01');
  assert.equal(analyticsToday(new Date('2026-10-28T15:59:59Z')), '2026-10-28');
  assert.equal(analyticsToday(new Date('2026-10-28T16:00:00Z')), today);
  const range = resolveAnalyticsDateRange({ preset: 'custom', from: '2024-02-29', to: '2024-03-01' }, today);
  assert.equal(range.from, '2024-02-29');
  assert.equal(range.timeZone, 'Asia/Manila');
  for (const [from, to] of [['2026-02-30', today], [today, '2026-01-01'], ['0000-01-01', today]]) {
    assert.throws(() => resolveAnalyticsDateRange({ preset: 'custom', from, to }, today), /valid reporting/);
  }
  assert.throws(() => validateAnalyticsGrouping('invalid'), /grouping/);
});

function branch(id, inactivityThresholdWeeks = 3, isActive = true) {
  return { id, name: id, code: null, isActive, inactivityThresholdWeeks };
}
function assemble(aggregates = emptyAnalyticsAggregates(), inactivity = [], branches = []) {
  return assembleAnalytics({ aggregates, inactivity, branches, range: resolveAnalyticsDateRange(undefined, today), grouping: 'week', asOfDate: today });
}
test('empty analytics produces zero counts, null denominators and empty series', () => {
  const result = assemble();
  assert.equal(result.membership.nonArchivedMembers, 0);
  assert.equal(result.attendance.averagePerService, null);
  assert.equal(result.inactivity.needsFollowUpPercent, null);
  assert.equal(result.inactivity.averageConsecutiveAbsentWeeks, null);
  assert.equal(result.contributions.totalAmount, '0.00');
  assert.equal(result.contributions.averageAmount, null);
  assert.equal(result.baptisms.total, 0);
  assert.equal(result.followUps.total, 0);
  assert.equal(result.branches.length, 0);
  assert.equal(result.attendance.weekly.length, 0);
});

test('inactivity summaries use existing calculation rules, own branch thresholds and unknown population', () => {
  const summaries = calculateWeeklyInactivity({
    members: [{ id: 'one', branchId: 'a', registrationDate: '2026-01-01' }, { id: 'two', branchId: 'b', registrationDate: '2026-01-01' }, { id: 'unknown', branchId: 'a', registrationDate: null }],
    services: ['2026-10-05', '2026-10-12', '2026-10-19'].flatMap((serviceDate, i) => ['a', 'b'].map((branchId) => ({ id: branchId + i, branchId, serviceDate, status: 'completed' }))),
    attendance: [], thresholds: new Map([['a', 3], ['b', 4]]), today,
  });
  const result = assemble(undefined, summaries, [branch('a'), branch('b', 4), branch('archivedBranch', 3, false)]);
  assert.equal(result.inactivity.monitoredMembers, 3);
  assert.equal(result.inactivity.needsFollowUpMembers, 1);
  assert.equal(result.inactivity.monitoringMembers, 1);
  assert.equal(result.inactivity.unknownMembers, 1);
  assert.equal(result.inactivity.needsFollowUpPercent, 50);
  assert.equal(result.inactivity.averageConsecutiveAbsentWeeks, 3);
  assert.equal(result.inactivity.approachingFollowUpThreshold, 1);
  assert.equal(result.branches[0].inactivity.needsFollowUpMembers, 1);
  assert.equal(result.branches[1].inactivity.needsFollowUpMembers, 0);
  assert.equal(result.branches[2].inactivity, null);
  assert.equal(summarizeInactivity([summaries[2]]).needsFollowUpPercent, null);
});

test('assembly preserves aggregate decimal strings, global distinct counts and separate stored membership values', () => {
  const data = emptyAnalyticsAggregates();
  data.contributions.push({ branchId: null, count: 10001, totalAmount: '99999999999900.01', averageAmount: '9999000099.98' });
  data.attendance.push({ branchId: null, completedServices: 2, physicalCheckIns: 2, uniqueMembers: 1, averagePerService: 1 });
  data.membership.push({ branchId: null, nonArchivedMembers: 4, storedActiveMembers: 1, archivedMembers: 2, recordsAddedInRange: 2, firstAttendancesInRange: 1, missingFirstAttendanceDate: 2 });
  data.weeklyAttendance.push(...[false, true].map((partial, i) => ({ branchId: null, weekStart: `2026-10-${i ? '12' : '05'}`, isFinished: true, isPartialRange: partial,
    completedServices: 1, physicalCheckIns: 1, uniqueMembers: 1, averagePerService: 1, eligibleMemberCount: null, participationRatePercent: null })));
  const result = assemble(data);
  assert.equal(result.contributions.totalAmount, '99999999999900.01');
  assert.equal(result.attendance.uniqueMembers, 1);
  assert.equal(result.attendance.eligibleCompletedServiceWeeks, 1);
  assert.equal(result.membership.storedActiveMembers, 1);
  assert.equal(result.inactivity.monitoringMembers, 0);
  assert.ok(!Object.hasOwn(result.attendance, 'branchId'));
});

function serverHarness({ permissions = ['reports.view'], branchIds = ['a', 'b'], rpcError = false, inactiveBranch = false, memberCount = 3, registrationDate = '2026-01-01T00:00:00Z', countError = false, selectedBranch = null, contributorBreakdown = [] } = {}) {
  const calls = [], reads = [], countReads = [], monitoringCalls = [], contributorCalls = [];
  const tables = {
    church_branches: [
      { id: 'a', name: 'Main', code: null, is_active: !inactiveBranch, inactivity_threshold_weeks: 3 },
      { id: 'b', name: 'Second', code: null, is_active: true, inactivity_threshold_weeks: 4 },
      { id: 'outside', name: 'Not permitted', code: null, is_active: true, inactivity_threshold_weeks: 3 },
    ],
    members: [
      { id: 'one', church_branch_id: 'a', first_attendance_date: '2022-05-10', created_at: registrationDate, member_status: 'inactive', is_archived: false },
      { id: 'two', church_branch_id: 'b', first_attendance_date: null, created_at: '2026-01-01T00:00:00Z', member_status: 'active', is_archived: false },
      { id: 'unknown', church_branch_id: 'a', first_attendance_date: '2022-05-10', created_at: null, member_status: 'inactive', is_archived: false },
      { id: 'archived', church_branch_id: 'a', first_attendance_date: '2026-01-01', created_at: '2026-01-01T00:00:00Z', member_status: 'active', is_archived: true },
      { id: 'foreign', church_branch_id: 'outside', first_attendance_date: '2026-01-01', created_at: '2026-01-01T00:00:00Z', member_status: 'active', is_archived: false },
    ],
    services: ['2026-10-05', '2026-10-12', '2026-10-19'].flatMap((service_date, i) => ['a','b','outside'].map((church_branch_id) => ({ id: church_branch_id + i, church_branch_id, service_date, status: 'completed' }))),
    attendance_records: [],
  };
  if (memberCount > 3) for (let i = 0; i < memberCount - 3; i++) tables.members.push({ ...tables.members[0], id: `extra${String(i).padStart(4, '0')}` });
  tables.financial_contributions = [];
  tables.baptism_records = [];
  tables.member_follow_ups = [];
  tables.member_migrations = [];
  tables.member_status_counts = [];
  class Query {
    constructor(table) { this.table = table; this.rows = [...tables[table]]; }
    value(row, key) { return key.split('.').reduce((value, part) => value?.[part], row); }
    select(columns, options = {}) { this.columns = columns; this.options = options; return this; }
    eq(key, value) { if(key==='attendance_records.attendance_status'){this.attendanceFilter=value;return this;}this.rows = this.rows.filter((row) => this.value(row, key) === value); return this; }
    not(key, _op, value) { this.rows = this.rows.filter(row => this.value(row,key) !== value && this.value(row,key) !== undefined); return this; }
    or(expression) { const ids=expression.match(/in\.\(([^)]+)\)/)[1].split(',');this.rows=this.rows.filter(row=>ids.includes(row.from_branch_id)||ids.includes(row.to_branch_id));return this; }
    in(key, values) { this.rows = this.rows.filter((row) => values.includes(this.value(row, key))); return this; }
    gte(key, value) { this.rows = this.rows.filter((row) => this.value(row, key) >= value); return this; }
    lte(key, value) { this.cutoff = value; this.rows = this.rows.filter((row) => this.value(row, key) != null && (key === 'created_at' ? Date.parse(this.value(row, key)) <= Date.parse(value) : this.value(row, key) <= value)); return this; }
    order(key,options={}) { this.orders??=[];this.orders.push({key,options});this.rows.sort((a,b)=>{for(const {key,options} of this.orders){const diff=String(a[key]??'').localeCompare(String(b[key]??''));if(diff)return diff*(options.ascending===false?-1:1);}return 0;});return this; }
    limit(count) { return this.range(0, count - 1); }
    async maybeSingle() {
      const result = await this;
      return { ...result, data: result.data[0] ?? null };
    }
    range(from, to) { this.rows = this.rows.slice(from, to + 1); return this; }
    then(resolve, reject) { reads.push(this.table); if(this.options.head)countReads.push({columns:this.columns,options:this.options,cutoff:this.cutoff});return Promise.resolve({ data: this.options.head ? null : this.attendanceFilter ? this.rows.map(row=>({...row,attendance_records:[{count:(row.attendance_records??[]).filter(record=>record.attendance_status===this.attendanceFilter).length}]})) : this.rows, count: this.options.count ? this.rows.length : null, error: this.options.head && countError ? {message:'PRIVATE_COUNT_ERROR'} : null }).then(resolve, reject); }
  }
  const admin = {
    from: (table) => { assert.ok(Object.hasOwn(tables, table), `Analytics must not fetch ${table} raw`); return new Query(table); },
    rpc: async (name, args) => {
      if (name === 'get_module_summary') { contributorCalls.push(args); return {data:{breakdown:contributorBreakdown},error:rpcError ? {message:'PRIVATE_BREAKDOWN_ERROR'} : null}; }
      if (name === 'get_report_monitoring_totals') {
        monitoringCalls.push(args);
        const active = tables.church_branches.filter(b => b.is_active && args.p_branch_ids.includes(b.id));
        const summaries = calculateWeeklyInactivity({
          members: tables.members.filter(m => !m.is_archived && active.some(b => b.id === m.church_branch_id)).map(m => ({id:m.id,branchId:m.church_branch_id,registrationDate:m.created_at ? require('../lib/inactivity/calculate.ts').manilaDateFromTimestamp(m.created_at) : null})),
          services: tables.services.map(s => ({id:s.id,branchId:s.church_branch_id,serviceDate:s.service_date,status:s.status})),
          attendance: tables.attendance_records.map(a => ({memberId:a.member_id,serviceId:a.service_id,status:a.attendance_status})),
          thresholds: new Map(active.map(b => [b.id,b.inactivity_threshold_weeks])), today:args.p_today,
        });
        return {data:[{branchId:null,...summarizeInactivity(summaries)},...active.map(b=>({branchId:b.id,...summarizeInactivity(summaries.filter(s=>s.branchId===b.id))}))],error:null};
      }
      calls.push({ name, args }); return { data: name === "get_member_status_history" ? {trackingStartedAt:"2026-11-18T00:00:00Z",points:[]} : emptyAnalyticsAggregates(), error: rpcError ? { message: 'INTERNAL DATABASE ERROR' } : null };
    },
  };
  const api = loadTypeScript('lib/analytics/server.ts', {
    'server-only': {},
    '@/lib/portal-branch-server': {getPortalBranchId:async()=>selectedBranch},
    '@/lib/permissions-server': { requirePermission: async (permission) => { assert.equal(permission, 'reports.view'); if (!permissions.includes(permission)) throw new Error('Access denied'); return { user: { id: 'reporter' }, permissions }; } },
    '@/lib/branch-access': { getUserBranchScope: async () => ({ branchIds, isSystemAdmin: false }) },
    '@/lib/supabase/admin': { createAdminClient: () => admin },
    './date-range': { resolveAnalyticsDateRange, validateAnalyticsGrouping, validAnalyticsDate: loadTypeScript('lib/analytics/date-range.ts').validAnalyticsDate, analyticsToday: () => today },
  });
  return { ...api, tables, calls, reads, countReads, monitoringCalls, contributorCalls, admin };
}

test('sole server entry requires reports.view, honors selected scope, and does not need operational module permissions', async () => {
  const h = serverHarness();
  const result = await h.getAnalyticsOverview({ branchId: 'a' });
  assert.equal(result.branches.length, 1);
  assert.equal(result.branches[0].branch.id, 'a');
  assert.equal(result.inactivity.needsFollowUpMembers, 1);
  assert.equal(result.inactivity.unknownMembers, 1);
  assert.equal(result.inactivity.monitoredMembers, 2, 'Archived, other-branch members are excluded; stored inactive member remains');
  assert.equal(h.calls.length, 1);
  assert.equal(h.calls[0].name, 'get_reports_analytics');
  assert.deepEqual(Array.from(h.calls[0].args.p_branch_ids), ['a']);
  assert.equal(h.calls[0].args.p_as_of, today);
  assert.ok(!h.reads.includes('financial_contributions'));
  await assert.rejects(h.getAnalyticsOverview({ branchId: 'outside' }), /outside your access/);
  const denied = serverHarness({ permissions: ['inactivity.view', 'follow_ups.view'] });
  await assert.rejects(denied.getAnalyticsOverview(), /Access denied/);
  assert.equal(denied.reads.length, 0);
  assert.equal(denied.calls.length, 0);
});

test('end-date membership includes earlier registrations, honors Manila midnight and ignores the start date', async () => {
  const h = serverHarness();
  const member = (id, branch, created, archived = false) => ({id,church_branch_id:branch,created_at:created,is_archived:archived,member_status:'active'});
  h.tables.members.splice(0,h.tables.members.length,
    member('earlier','a','2020-01-01T00:00:00Z'),
    member('before-start','a','2026-09-30T00:00:00Z'),
    member('last-millisecond','a','2026-10-29T15:59:59.999Z'),
    member('next-day','a','2026-10-29T16:00:00Z'),
    member('archived-registration','a','2021-01-01T00:00:00Z',true),
    member('other-branch','b','2020-01-01T00:00:00Z'),
    member('inaccessible','outside','2020-01-01T00:00:00Z'),
    member('unknown-date','a',null));
  const report = (from,to,branchId='a') => h.getAnalyticsOverview({branchId,range:{preset:'custom',from,to}});
  assert.equal((await report('2026-10-01','2026-10-29')).membersAtEndDate,3);
  assert.equal((await report('2026-10-20','2026-10-29')).membersAtEndDate,3);
  assert.equal((await report('2026-09-01','2026-09-30')).membersAtEndDate,2);
  assert.equal((await h.getAnalyticsOverview({range:{preset:'custom',from:'2026-10-01',to:'2026-10-29'}})).membersAtEndDate,4);
  assert.equal(h.countReads[0].cutoff,'2026-10-29T23:59:59.999999+08:00');
  assert.equal(h.countReads[0].options.head,true);assert.equal(h.countReads[0].options.count,'exact');
  assert.equal((await serverHarness({branchIds:[]}).getAnalyticsOverview()).membersAtEndDate,0);
  await assert.rejects(serverHarness({countError:true}).getAnalyticsOverview(),error=>/Unable to load reporting/.test(error.message)&&!error.message.includes('PRIVATE_COUNT_ERROR'));
});

test('May 31 membership total excludes archived registrations: 699 active plus 39 inactive', async () => {
  const h = serverHarness();
  const member = (id, member_status, is_archived = false, created_at = '2026-05-01T00:00:00Z', church_branch_id = 'a') =>
    ({id, member_status, is_archived, created_at, church_branch_id});
  h.tables.members.splice(0, h.tables.members.length,
    ...Array.from({length:699}, (_, i) => member(`active-${i}`, 'active')),
    ...Array.from({length:39}, (_, i) => member(`inactive-${i}`, 'inactive')),
    member('archived', 'active', true),
    member('next-day', 'active', false, '2026-05-31T16:00:00Z'),
    member('outside-scope', 'active', false, '2026-05-01T00:00:00Z', 'outside'));
  const result = await h.getAnalyticsOverview({branchId:'a', range:{preset:'custom', from:'2026-05-01', to:'2026-05-31'}});
  assert.equal(result.membersAtEndDate, 699 + 39);
});

test('all accessible branches keep differing thresholds and never expand to foreign branches', async () => {
  const h = serverHarness();
  const result = await h.getAnalyticsOverview();
  assert.equal(result.branches.length, 2);
  assert.equal(result.inactivity.needsFollowUpMembers, 1);
  assert.equal(result.inactivity.monitoringMembers, 1);
  assert.equal(result.inactivity.approachingFollowUpThreshold, 1);
  assert.equal(result.asOfDate, today);
  assert.equal(h.calls[0].args.p_branch_ids.length, 2);
  assert.equal(h.reads.filter((table) => table === 'services').length, 0, 'Monitoring stays in PostgreSQL');
});

test('dashboard comparison reads current monitoring once even without React request memoization', async () => {
  const h = serverHarness();
  const [current, previous] = await h.getAnalyticsOverviewPair(
    { range: { preset: 'custom', from: '2026-10-01', to: today } },
    { range: { preset: 'custom', from: '2026-09-01', to: '2026-09-30' } },
  );
  assert.equal(current.status, 'fulfilled');
  assert.equal(previous.status, 'fulfilled');
  assert.equal(h.monitoringCalls.length, 1);
  assert.equal(h.reads.filter(table => table === 'attendance_records').length, 0);
  assert.equal(h.calls.filter(call => call.name === 'get_reports_analytics').length, 2);
  assert.deepEqual(current.value.inactivity, previous.value.inactivity);
});

test('heavy range aggregations wait for shared monitoring instead of competing with it', async () => {
  const h=serverHarness(),original=h.admin.rpc;
  let release;
  h.admin.rpc=(name,args)=>name==='get_report_monitoring_totals'
    ? new Promise(resolve=>{release=()=>original(name,args).then(resolve);})
    : original(name,args);
  const pending=h.getAnalyticsOverviewPair({},{});
  await new Promise(resolve=>setImmediate(resolve));
  assert.equal(typeof release,'function');assert.equal(h.calls.length,0);
  release();const results=await pending;assert(results.every(r=>r.status==='fulfilled'));
  assert.equal(h.monitoringCalls.length,1);assert.equal(h.calls.length,2);
});

test('Reports inactivity and approaching-threshold metrics use registration date, independent of first attendance history', async () => {
  const h = serverHarness({ registrationDate: '2026-10-14T00:00:00Z' });
  const result = await h.getAnalyticsOverview({ branchId: 'a' });
  assert.equal(result.inactivity.needsFollowUpMembers, 0);
  assert.equal(result.inactivity.monitoringMembers, 1);
  assert.equal(result.inactivity.unknownMembers, 1);
  assert.equal(result.inactivity.approachingFollowUpThreshold, 0);
  assert.equal(result.branches[0].inactivity.needsFollowUpMembers, 0);
});

test('empty access is safe, inactive branches retain historical aggregates but no current inactivity, failures hide database details', async () => {
  const empty = serverHarness({ branchIds: [] });
  assert.equal((await empty.getAnalyticsOverview()).membership.nonArchivedMembers, 0);
  assert.equal(empty.calls.length, 0);
  const historical = await serverHarness({ inactiveBranch: true }).getAnalyticsOverview({ branchId: 'a' });
  assert.equal(historical.branches[0].inactivity, null);
  const broken = serverHarness({ rpcError: true });
  await assert.rejects(broken.getAnalyticsOverview(), (error) => !error.message.includes('INTERNAL DATABASE ERROR') && /Unable to load reporting/.test(error.message));
});

test('monitoring summaries cover all members without downloading attendance or service history', async () => {
  const h = serverHarness({ memberCount: 507 });
  const result = await h.getAnalyticsOverview();
  assert.equal(result.inactivity.monitoredMembers, 507);
  assert.equal(h.reads.filter((table) => table === 'members').length, 2, 'Only two exact head counts');
  assert.equal(h.countReads.length, 2);
  assert.equal(h.reads.filter((table) => table === 'services').length, 0);
  assert.equal(h.reads.filter((table) => table === 'attendance_records').length, 0);
  assert.equal(h.monitoringCalls.length, 1);
  assert.equal(h.calls.length, 1);
});


test('inactive count uses explicit status and excludes archives and outside branches',async()=>{
 const h=serverHarness();
 h.tables.members.push({id:'unspecified',church_branch_id:'a',is_archived:false,member_status:null});
 h.tables.members.push({id:'old',church_branch_id:'a',is_archived:true,member_status:'inactive'});
 h.tables.members.push({id:'private',church_branch_id:'outside',is_archived:false,member_status:'inactive'});
 assert.equal((await h.getAnalyticsOverview({branchId:'a'})).membership.storedInactiveMembers,2);
});
test('status history loader enforces reporting access and global branch and date filters',async()=>{
 const h=serverHarness({selectedBranch:'a'});
 await h.getMemberStatusHistory({range:{preset:'custom',from:'2026-10-01',to:'2026-10-29'},grouping:'day'});
 assert.equal(h.calls[0].name,'get_member_status_history');
 assert.deepEqual(JSON.parse(JSON.stringify(h.calls[0].args)),{p_actor_id:'reporter',p_branch_ids:['a'],p_from:'2026-10-01',p_to:'2026-10-29',p_grouping:'day'});
 await assert.rejects(h.getMemberStatusHistory({branchId:'b'}),/branch has changed/);
 await assert.rejects(serverHarness().getMemberStatusHistory({branchId:'outside'}),/outside your access/);
 const denied=serverHarness({permissions:[]});await assert.rejects(denied.getMemberStatusHistory(),/Access denied/);assert.equal(denied.calls.length,0);
 await assert.rejects(serverHarness({rpcError:true}).getMemberStatusHistory(),/could not be loaded/);
});


test('most-attended service counts present attendance in completed services inside the selected dates and scope',async()=>{
 const h=serverHarness();
 const service=(id,branch,date,status,present)=>({id,name:'Service '+id,church_branch_id:branch,service_date:date,start_time:'10:00',status,present_count:present});
 h.tables.services.splice(0,h.tables.services.length,service('first','a','2026-10-01','completed',2),service('latest','a','2026-10-29','completed',2),service('other','b','2026-10-15','completed',3),service('foreign','outside','2026-10-20','completed',10),service('old','a','2026-09-29','completed',12),service('scheduled','a','2026-10-20','scheduled',15));
 const winner=await h.getMostAttendedService({branchId:'a',range:{preset:'custom',from:'2026-10-01',to:'2026-10-29'}});
 assert.equal(winner.id,'latest');assert.equal(winner.attendees,2);assert.equal(winner.name,'Service latest');
 assert.equal((await h.getMostAttendedService()).id,'other');
 assert.equal(await h.getMostAttendedService({branchId:'a',range:{preset:'custom',from:'2026-10-02',to:'2026-10-03'}}),null);
 await assert.rejects(h.getMostAttendedService({branchId:'outside'}),/outside your access/);
 await assert.rejects(serverHarness({permissions:[]}).getMostAttendedService(),/Access denied/);
 await assert.rejects(serverHarness({selectedBranch:'a'}).getMostAttendedService({branchId:'b'}),/branch has changed/);
 assert.equal(await serverHarness({branchIds:[]}).getMostAttendedService(),null);
});
test('most-attended service searches beyond the first service page',async()=>{
 const h=serverHarness({selectedBranch:'a'});
 h.tables.services.splice(0,h.tables.services.length,...Array.from({length:507},(_,i)=>({id:String(i).padStart(4,'0'),name:'Service '+i,church_branch_id:'a',service_date:'2026-10-20',start_time:'10:00',status:'completed',present_count:i===506?3:1})));
 const winner=await h.getMostAttendedService();assert.equal(winner.id,'0506');assert.equal(winner.attendees,3);assert.equal(h.reads.filter(table=>table==='services').length,1);
});


test('contributor totals reuse exact aggregates in the authorized date and receiving-branch scope', async () => {
  const h = serverHarness({selectedBranch:'a',contributorBreakdown:[
    {branchId:null,label:'member',value:'99999999999900.01'},
    {branchId:null,label:'visitor',value:'0.10'},
    {branchId:'a',label:'member',value:'99999999999900.01'},
  ]});
  const totals = await h.getContributionContributorTotals({range:{preset:'custom',from:'2026-10-01',to:'2026-10-29'}});
  assert.deepEqual(JSON.parse(JSON.stringify(totals)),{member:'99999999999900.01',visitor:'0.10',anonymous:'0.00'});
  assert.deepEqual(JSON.parse(JSON.stringify(h.contributorCalls[0])),{p_module:'contributions',p_branch_ids:['a'],p_from:'2026-10-01',p_to:'2026-10-29'});
  assert.ok(!h.reads.includes('financial_contributions'),'No raw contributions or identities are downloaded');
  await assert.rejects(h.getContributionContributorTotals({branchId:'b'}),/branch has changed/);
  await assert.rejects(serverHarness().getContributionContributorTotals({branchId:'foreign'}),/outside your access/);
  await assert.rejects(serverHarness({permissions:[]}).getContributionContributorTotals(),/Access denied/);
});

test('empty contributor totals are zero while a failed aggregation remains unavailable', async () => {
  const h = serverHarness({branchIds:[]});
  assert.deepEqual(JSON.parse(JSON.stringify(await h.getContributionContributorTotals())),{member:'0.00',visitor:'0.00',anonymous:'0.00'});
  assert.equal(h.contributorCalls.length,0);
  await assert.rejects(serverHarness({rpcError:true}).getContributionContributorTotals(),/could not be loaded/);
  await assert.rejects(serverHarness({contributorBreakdown:[{branchId:null,label:'member',value:'invalid'}]}).getContributionContributorTotals(),/unavailable/);
});


test('contributor averages use each category count, exact centavos and the same branch/date scope', async () => {
  const h=serverHarness({selectedBranch:'a',contributorBreakdown:[{branchId:null,label:'member',value:'99999999999900.01'},{branchId:null,label:'visitor',value:'0.10'}]});
  const row=(id,branch,type,date)=>({id,church_branch_id:branch,contributor_type:type,contribution_date:date});
  h.tables.financial_contributions.push(row('one','a','member','2026-10-01'),row('two','a','member','2026-10-29'),row('visitor','a','visitor','2026-10-20'),row('foreign','b','member','2026-10-20'),row('old','a','member','2026-09-30'));
  const summary=await h.getContributionContributorSummary({range:{preset:'custom',from:'2026-10-01',to:'2026-10-29'}});
  assert.deepEqual(JSON.parse(JSON.stringify(summary.averages)),{member:'49999999999950.01',visitor:'0.10',anonymous:null});
  assert.equal(h.countReads.length,3);assert.ok(h.countReads.every(read=>read.options.head&&read.columns==='id'));
  await assert.rejects(serverHarness({countError:true}).getContributionContributorSummary(),/could not be loaded/);
  const empty=await serverHarness({branchIds:[]}).getContributionContributorSummary();assert.equal(empty.averages.member,null);
});

test('All Time starts at the earliest authorized operational date, using Manila timestamp dates', async () => {
  const h=serverHarness({selectedBranch:'a'});
  h.tables.members.splice(0,h.tables.members.length,{id:'old-member',church_branch_id:'a',created_at:'2020-01-01T00:00:00Z',birth_date:'1900-01-01'});
  h.tables.baptism_records.push({id:'older-foreign',church_branch_id:'b',baptism_date:'1980-01-01'});
  h.tables.member_migrations.push({id:'movement',from_branch_id:'a',to_branch_id:'b',recorded_at:'2018-12-31T18:00:00Z'},{id:'outside',from_branch_id:'outside',to_branch_id:null,recorded_at:'1940-01-01T00:00:00Z'});
  assert.equal(await h.getAnalyticsStartDate(),'2019-01-01');
  assert.equal(await serverHarness({branchIds:[]}).getAnalyticsStartDate(),today);
  await assert.rejects(h.getAnalyticsStartDate('b'),/branch has changed/);
  await assert.rejects(serverHarness().getAnalyticsStartDate('outside'),/outside your access/);
});
