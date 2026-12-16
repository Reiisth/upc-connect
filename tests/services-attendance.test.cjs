/* eslint-disable @typescript-eslint/no-require-imports -- Existing Node test harness uses CommonJS. */
const test = require('node:test');
const assert = require('node:assert/strict');
const { spawnSync } = require('node:child_process');
const React = require('react');
const { renderToStaticMarkup } = require('react-dom/server');
const { loadTypeScript } = require('./helpers/load-typescript.cjs');

const id = (n) => `00000000-0000-0000-0000-${String(n).padStart(12, '0')}`;
const serviceId = id(1), branch = id(2), otherBranch = id(3);
const denied = /redirect:\/access-denied/;

function harness({ permissions = ['services.update', 'services.create', 'attendance.view', 'attendance.record', 'attendance.correct'],
  status = 'ongoing', branchIds = [branch, otherBranch], archivedAccount = false, anonymous = false,
  raceInsert = false, failTable, concurrentStatus, startsDuringSubmit = false } = {}) {
  let clock = '2026-10-25T02:00:00Z';
  const Clock = class extends Date { constructor(...args) { super(...(args.length ? args : [clock])); } static now() { return new Date(clock).getTime(); } };
  const db = {
    church_branches: [branch, otherBranch].map((key) => ({ id: key, name: key === branch ? 'Service branch' : 'Other branch', code: null, is_active: true })),
    services: [{ id: serviceId, name: 'Worship', service_type: 'sunday_morning', church_branch_id: branch,
      service_date: status === 'scheduled' ? '2026-10-26' : '2026-10-25', start_time: '09:00:00', status, notes: null }],
    service_types: [{ key: 'sunday_morning', name: 'Sunday Morning', is_active: true }],
    members: [
      { id: id(11), first_name: 'Current', last_name: 'Member', church_branch_id: branch, is_archived: false, member_status: 'active' },
      { id: id(12), first_name: 'Transferred', last_name: 'Member', church_branch_id: otherBranch, is_archived: false, member_status: 'active' },
      { id: id(13), first_name: 'Archived', last_name: 'Member', church_branch_id: branch, is_archived: true, member_status: 'active' },
      { id: id(14), first_name: 'Inactive', last_name: 'Member', church_branch_id: branch, is_archived: false, member_status: 'inactive' },
    ],
    attendance_records: [], visitor_attendance: [], financial_contributions: [], profiles: [{ id: id(50), display_name: 'Recorder' }],
  };
  const events = [];
  let raced = false;
  function record(memberId, attendanceStatus = 'present') {
    const row = { id: id(100 + db.attendance_records.length), service_id: serviceId, member_id: memberId,
      attendance_status: attendanceStatus, check_in_time: '2026-10-25T01:12:34.567Z', method: 'qr', recorded_by: id(50) };
    db.attendance_records.push(row); return row;
  }
  class Query {
    constructor(table) { this.table = table; this.filters = []; this.write = null; this.bounds = null; this.maximum = null; }
    select(columns, options) { this.columns = columns; this.options=options; return this; }
    eq(key, value) { this.filters.push((row) => row[key] === value); return this; }
    in(key, values) { this.filters.push((row) => values.includes(row[key])); return this; }
    or(filter) {
      if (!filter.includes('.ilike.')) {const [key,op,value] = filter.split('.'); this.filters.push(row => op === 'is' ? row[key] === null : row[key] === value); return this;}
      const clauses = filter.split(',').map(part => part.split('.ilike.%'));
      this.filters.push(row => clauses.some(([key,pattern]) => String(row[key] ?? '').toLowerCase().includes(pattern.slice(0,-1).toLowerCase()))); return this;
    }
    gte(key,value) {this.filters.push(row=>row[key]>=value);return this;}
    lte(key,value) {this.filters.push(row=>row[key]<=value);return this;}
    order() { return this; }
    limit(count, options) { if(!options)this.maximum = count; return this; }
    range(from, to) { this.bounds = [from, to]; return this; }
    overrideTypes() { return this; }
    update(payload) { this.write = ['update', payload]; return this; }
    insert(payload) { this.write = ['insert', payload]; return this; }
    delete() { this.write = ['delete']; return this; }
    result(single = false) {
      events.push({ table: this.table, operation: this.write?.[0] ?? 'read', columns: this.columns });
      if (startsDuringSubmit && this.table === 'attendance_records' && !this.write) clock='2026-10-27T02:00:00Z';
      if (failTable === this.table) return { data: null, error: { message: 'query failed' } };
      const source = db[this.table]; assert.ok(source, `Unexpected table ${this.table}`);
      let selected = source.filter((row) => this.filters.every((filter) => filter(row)));
      if(this.columns?.includes("attendance_records!inner"))selected=selected.filter(row=>db.attendance_records.some(record=>record.service_id===row.id));
      const count=this.options?.count?selected.length:undefined;
      if (this.write?.[0] === 'insert') {
        const payload = this.write[1];
        if (this.table === 'attendance_records') {
          if (raceInsert && !raced) {
            raced = true; record(payload.member_id, 'excused');
            if (concurrentStatus) db.services[0].status = concurrentStatus;
          }
          if (source.some((row) => row.service_id === payload.service_id && row.member_id === payload.member_id)) {
            return { data: null, error: { code: '23505', message: 'duplicate' } };
          }
        }
        const inserted = { id: id(999), ...payload }; source.push(inserted); selected = [inserted];
      }
      if (this.write?.[0] === 'update') selected.forEach((row) => Object.assign(row, this.write[1]));
      if (this.write?.[0] === 'delete') {
        if (this.table === 'services') {
          db.attendance_records = db.attendance_records.filter(record => !selected.some(row => row.id === record.service_id));
          for (const contribution of db.financial_contributions) {
            const service = selected.find(row => row.id === contribution.service_id);
            if (service) Object.assign(contribution, { service_id: null, deleted_service_name: service.name });
          }
        }
        db[this.table] = source.filter(row => !selected.includes(row));
      }
      if (this.maximum !== null) selected = selected.slice(0, this.maximum);
      if (this.bounds) selected = selected.slice(this.bounds[0], this.bounds[1] + 1);
      const output = selected.map((row) => ({ ...row }));
      return { data: this.options?.head ? null : single ? output[0] ?? null : output, error: null, count };
    }
    maybeSingle() { return Promise.resolve(this.result(true)); }
    single() { return Promise.resolve(this.result(true)); }
    then(resolve, reject) { return Promise.resolve(this.result()).then(resolve, reject); }
  }
  function redirect(url) { throw new Error(`redirect:${url}`); }
  async function active() {
    if (anonymous) redirect('/login');
    if (archivedAccount) redirect('/access-denied');
    return { user: { id: id(50) } };
  }
  const admin = { from: (table) => new Query(table), rpc: async (name,args) => {
      if (name === 'record_visitor_attendance') {
        events.push({ operation: name, args });
        return { data: null, error: null };
      }
      if(name!=='finalize_service_attendance')return {data:{totals:[],trend:[],breakdown:[]},error:null};
      const service=db.services.find(s=>s.id===args.p_service_id);
      const existing=db.attendance_records.filter(a=>a.service_id===service.id);
      const missing=db.members.filter(m=>m.church_branch_id===service.church_branch_id&&!m.is_archived&&['active','inactive'].includes(m.member_status)&&!existing.some(a=>a.member_id===m.id));
      const summary={present:existing.filter(a=>a.attendance_status==='present').length,excused:existing.filter(a=>a.attendance_status==='excused').length,absent:existing.filter(a=>a.attendance_status==='absent').length,missing:missing.length};
      if(!args.p_preview){missing.forEach(m=>record(m.id,'absent'));service.status='completed';}
      return {data:{...summary,generatedAbsent:missing.length,success:true},error:null};
    } };
  const stubs = {
    'server-only': {},
    'next/navigation': { unstable_rethrow: error => {if(String(error?.message).startsWith('redirect:')) throw error;}, redirect, notFound: () => redirect('/not-found'), useRouter: () => ({ refresh() {} }) },
    'next/cache': { revalidatePath: (url) => events.push({ revalidate: url }) },
    'next/link': { __esModule: true, default: (props) => React.createElement('a', props) },
    '@/lib/auth': { requireActiveAccount: active },
    '@/lib/permissions-server': { requirePermission: async (permission) => {
      const { user } = await active(); if (!permissions.includes(permission)) redirect('/access-denied'); return { user, permissions };
    } },
    '@/lib/branch-access': { getUserBranchScope: async () => ({ branchIds, isSystemAdmin: false }) },
    '@/lib/supabase/admin': { createAdminClient: () => admin },
  };
  const load = (file) => loadTypeScript(file, stubs, {Date:Clock});
  const actions = () => load('app/portal/attendance/actions.ts');
  const serviceForm = (overrides = {}) => {
    const data = new FormData(); const row = { ...db.services[0], ...overrides };
    if (!Object.hasOwn(overrides, 'status')) delete row.status;
    for (const [key, value] of Object.entries(row)) if (value !== null) data.set(key, String(value));
    return data;
  };
  const attendanceForm = (memberId, overrides = {}) => {
    const data = new FormData();
    for (const [key, value] of Object.entries({ member_id: memberId, attendance_status: 'present', check_in_time: '2026-10-25T09:30', ...overrides })) data.set(key, value);
    return data;
  };
  const service = () => ({ id: serviceId, churchBranchId: branch });
  const rows = () => load('app/portal/attendance/data.ts').loadAttendanceRows(admin, service());
  async function page() {
    const wrapper = load('app/portal/services/[serviceId]/attendance/page.tsx').default({ params: Promise.resolve({ serviceId }) });
    return wrapper.props.children.type(wrapper.props.children.props);
  }
  return { db, events, load, admin, record, actions, serviceForm, attendanceForm, rows, page, setNow: value => {clock=value;} };
}

test('scheduled service branch/date remain editable without dependents and old/new branch authorization still applies', async () => {
  const h = harness({status:'scheduled'});
  await assert.rejects(h.load('app/portal/services/actions.ts').updateService(serviceId,
    h.serviceForm({ church_branch_id: otherBranch, service_date: '2026-10-26' })), /redirect:\/portal\/services/);
  assert.equal(h.db.services[0].church_branch_id, otherBranch); assert.equal(h.db.services[0].service_date, '2026-10-26');
  const scoped = harness({status:'scheduled', branchIds: [branch] });
  await assert.rejects(scoped.load('app/portal/services/actions.ts').updateService(serviceId,
    scoped.serviceForm({ church_branch_id: otherBranch })), /branches assigned/);
});

test('attendance locks service branch and calendar date; metadata changes do not rewrite attendance timestamps', async () => {
  const h = harness({status:'scheduled'}); const attendance = h.record(id(11)); const before = attendance.check_in_time;
  const action = h.load('app/portal/services/actions.ts').updateService;
  await assert.rejects(action(serviceId, h.serviceForm({ church_branch_id: otherBranch })), /branch cannot change/);
  await assert.rejects(action(serviceId, h.serviceForm({ service_date: '2026-10-27' })), /date cannot change/);
  await assert.rejects(action(serviceId, h.serviceForm({ name: 'Corrected name', start_time: '10:00' })), /redirect:/);
  assert.equal(attendance.check_in_time, before); assert.equal(h.db.services[0].name, 'Corrected name');
});

test('linked contributions lock branch; their own contribution_date is not rewritten by service date editing', async () => {
  const h = harness({status:'scheduled'}); h.db.financial_contributions.push({ id: id(500), service_id: serviceId, church_branch_id: branch, contribution_date: '2026-10-25' });
  const action = h.load('app/portal/services/actions.ts').updateService;
  await assert.rejects(action(serviceId, h.serviceForm({ church_branch_id: otherBranch })), /branch cannot change/);
  await assert.rejects(action(serviceId, h.serviceForm({ service_date: '2026-10-26' })), /redirect:/);
  assert.equal(h.db.financial_contributions[0].contribution_date, '2026-10-25');
});

test('explicit lifecycle actions are forward-only; terminal Services cannot reopen', async () => {
 for(const [from,to,allowed] of [['scheduled','completed',false],['scheduled','cancelled',true],['ongoing','completed',true],['ongoing','cancelled',true],['completed','cancelled',false],['cancelled','completed',false]]) {
  const h=harness({status:from});const work=h.load('app/portal/services/actions.ts').finishService(serviceId,to);
  if(allowed) await work; else await assert.rejects(work,/cannot return/);
  assert.equal(h.db.services[0].status,allowed?to:from);
 }
});

test('inactive managed types remain preservable on edit but cannot be selected for new or changed services', async () => {
  const h = harness({status:'scheduled'});
  h.db.service_types.push({ key: 'retired_service', name: 'Retired Service', is_active: false });
  h.db.services[0].service_type = 'retired_service';
  await assert.rejects(h.load('app/portal/services/actions.ts').updateService(serviceId,
    h.serviceForm({ name: 'Metadata correction' })), /redirect:\/portal\/services/);
  assert.equal(h.db.services[0].service_type, 'retired_service');
  await assert.rejects(h.load('app/portal/services/actions.ts').updateService(serviceId,
    h.serviceForm({ service_type: 'retired_service', name: 'Metadata correction 2' })), /redirect:\/portal\/services/);
  await assert.rejects(h.load('app/portal/services/actions.ts').updateService(serviceId,
    h.serviceForm({ service_type: 'missing_type' })), /active service type/);
  await assert.rejects(h.load('app/portal/services/actions.ts').createService(
    h.serviceForm({ service_type: 'retired_service' })), /active service type/);
});

test('historical archived/inactive/transferred attendees remain visible without duplicate roster rows', async () => {
  const h = harness({ status: 'completed' }); for (const member of h.db.members) h.record(member.id);
  const rows = await h.rows(); assert.equal(rows.length, 4);
  assert.equal(rows.filter((row) => row.isCurrentlyEligible).length, 2);
  assert.equal(rows.filter((row) => row.attendance).length, 4);
  assert.ok(rows.some((row) => row.member.firstName === 'Transferred'));
  assert.ok(rows.some((row) => row.member.isArchived));
  const html = renderToStaticMarkup(await h.page());
  assert.ok(html.includes('Historical attendee')); assert.ok(html.includes('Archived'));
});

test('historical counts remain unchanged after every current-member change, while eligibility changes separately', async () => {
  const h = harness(); h.record(id(11), 'present'); h.record(id(12), 'present'); h.record(id(13), 'excused');
  const summary = h.load('app/portal/attendance/types.ts').getAttendanceSummary;
  const before = summary(await h.rows());
  h.db.members[0].is_archived = true; h.db.members[1].church_branch_id = branch; h.db.members[2].member_status = 'inactive';
  const after = summary(await h.rows());
  for (const key of ['present', 'absent', 'excused', 'totalRecorded', 'totalCheckIns']) assert.equal(after[key], before[key]);
  assert.equal(after.totalCheckIns, 2); assert.equal(after.totalRecorded, 3);
});

test('member identification fallback preserves a recorded fact if its member row is missing', async () => {
  const h = harness(); h.record(id(90));
  const row = (await h.rows()).find((row) => row.member.id === id(90));
  assert.ok(row.attendance); assert.equal(row.isCurrentlyEligible, false);
  assert.match(h.load('app/portal/attendance/types.ts').formatMemberName(row.member), /000000000090/);
});

test('ongoing corrections work after transfer, archive or stored inactivity without current-branch access', async () => {
  for (const memberId of [id(13), id(14)]) {
    const h = harness({ status: 'ongoing', branchIds: [branch], permissions: ['attendance.correct'] });
    const record = h.record(memberId);
    await h.actions().saveAttendanceRecord(serviceId, h.attendanceForm(memberId, { attendance_record_id: record.id }));
    assert.equal(record.attendance_status, 'present'); assert.equal(h.db.attendance_records.length, 1);
  }
});

test('new QR and manual attendance reject archived members', async () => {
  for (const memberId of [id(13)]) {
    const h = harness();
    await assert.rejects(h.actions().saveAttendanceRecord(serviceId, h.attendanceForm(memberId)), /non-archived/);
    await assert.rejects(h.actions().recordQrAttendance(serviceId, memberId), /not eligible/);
    assert.equal(h.db.attendance_records.length, 0);
  }
});

test('QR and manual allow only ongoing recording, with all other lifecycle states blocked', async () => {
  for (const status of ['scheduled', 'ongoing', 'completed', 'cancelled']) {
    for (const mode of ['manual', 'qr']) {
      const h = harness({ status });
      const work = mode === 'manual' ? h.actions().saveAttendanceRecord(serviceId, h.attendanceForm(id(11))) : h.actions().recordQrAttendance(serviceId, id(11));
      if (status === 'ongoing') { await work; assert.equal(h.db.attendance_records.length, 1); }
      else { await assert.rejects(work, /Scheduled|Completed|Cancelled/); assert.equal(h.db.attendance_records.length, 0); }
    }
  }
});

test('cancelled history is preserved, explicitly labelled, and cannot be corrected', async () => {
  const h = harness({ status: 'cancelled' }); const row = h.record(id(12));
  await assert.rejects(h.actions().saveAttendanceRecord(serviceId, h.attendanceForm(id(12))), /Cancelled/);
  assert.equal(row.attendance_status, 'present');
  const html = renderToStaticMarkup(await h.page());
  assert.ok(html.includes('This cancelled service has recorded attendance'));
  assert.ok(html.includes('Transferred')); assert.ok(!html.includes('>Correct<'));
});

test('correction requires its permission and a service inside actor scope; archived/anonymous actors are rejected', async () => {
  const noCorrect = harness({ permissions: ['attendance.record'] }); noCorrect.record(id(12));
  await assert.rejects(noCorrect.actions().saveAttendanceRecord(serviceId, noCorrect.attendanceForm(id(12))), denied);
  const foreign = harness({ branchIds: [otherBranch] }); foreign.record(id(12));
  await assert.rejects(foreign.actions().saveAttendanceRecord(serviceId, foreign.attendanceForm(id(12))), /outside your branch/);
  for (const options of [{ archivedAccount: true }, { anonymous: true }]) {
    const h = harness(options);
    await assert.rejects(h.actions().saveAttendanceRecord(serviceId, h.attendanceForm(id(11))), /redirect:/);
    await assert.rejects(h.actions().recordQrAttendance(serviceId, id(11)), /redirect:/);
    assert.equal(h.events.filter((event) => event.operation === 'insert').length, 0);
  }
});

test('stale/tampered correction record ID never falls back to a new attendance insert', async () => {
  const h = harness();
  await assert.rejects(h.actions().saveAttendanceRecord(serviceId, h.attendanceForm(id(11), { attendance_record_id: id(900) })), /no longer available/);
  assert.equal(h.db.attendance_records.length, 0);
});

test('QR duplicates including unique-insert races report the existing fact without overwrite', async () => {
  for (const raceInsert of [false, true]) {
    const h = harness({ raceInsert }); if (!raceInsert) h.record(id(11), 'excused');
    const result = await h.actions().recordQrAttendance(serviceId, id(11));
    assert.equal(result.outcome, 'duplicate'); assert.equal(result.attendanceStatus, 'excused');
    assert.equal(h.db.attendance_records.length, 1); assert.equal(h.db.attendance_records[0].method, 'qr');
  }
});

test('manual duplicate corrections preserve uniqueness; concurrent inserts still require correction authority and lifecycle', async () => {
  const h = harness(); const row = h.record(id(11));
  await h.actions().saveAttendanceRecord(serviceId, h.attendanceForm(id(11)));
  assert.equal(h.db.attendance_records.length, 1); assert.equal(row.attendance_status, 'present');
  for (const canCorrect of [false, true]) {
    const racing = harness({ raceInsert: true, permissions: canCorrect ? ['attendance.record', 'attendance.correct'] : ['attendance.record'] });
    const work = racing.actions().saveAttendanceRecord(serviceId, racing.attendanceForm(id(11)));
    if (canCorrect) await work; else await assert.rejects(work, denied);
    assert.equal(racing.db.attendance_records.length, 1);
    assert.equal(racing.db.attendance_records[0].attendance_status, canCorrect ? 'present' : 'excused');
  }
  const cancelled = harness({ raceInsert: true, concurrentStatus: 'cancelled' });
  await assert.rejects(cancelled.actions().saveAttendanceRecord(serviceId, cancelled.attendanceForm(id(11))), /Cancelled/);
  assert.equal(cancelled.db.attendance_records[0].attendance_status, 'excused');
});

test('Manila datetime-local input produces deterministic UTC and rejects normalized invalid dates', async () => {
  const h = harness(); await h.actions().saveAttendanceRecord(serviceId, h.attendanceForm(id(11)));
  assert.equal(h.db.attendance_records[0].check_in_time, '2026-10-25T01:30:00.000Z');
  const api = h.load('lib/manila-time.ts');
  assert.equal(api.toManilaDateTimeValue('2026-10-24T16:00:00Z'), '2026-10-25T00:00:00');
  for (const value of ['2026-02-30T09:00', '2026-13-01T09:00', '2026-10-25T24:00', '2026-10-25T09:60', '2026-10-25T09:00Z']) {
    assert.throws(() => api.parseManilaDateTime(value), /valid Manila/);
  }
});

test('host timezone cannot change manual interpretation, edit values or service sorting instants', () => {
  const source = `const api=require('./tests/helpers/load-typescript.cjs').loadTypeScript('lib/manila-time.ts');
    process.stdout.write(JSON.stringify([api.parseManilaDateTime('2026-10-25T09:30'),api.toManilaDateTimeValue('2026-10-25T01:30:00Z'),api.serviceTimestamp('2026-10-25','09:30')]));`;
  const results = ['UTC', 'America/Los_Angeles', 'Asia/Manila'].map((TZ) => {
    const child = spawnSync(process.execPath, ['-e', source], { cwd: process.cwd(), env: { ...process.env, TZ }, encoding: 'utf8' });
    assert.equal(child.status, 0, child.stderr); return child.stdout;
  });
  assert.equal(results[0], results[1]); assert.equal(results[1], results[2]);
});

test('unchanged correction time preserves subsecond timestamp rather than shifting or rounding it', async () => {
  const h = harness({ status: 'ongoing' }); const row = h.record(id(12)); const before = row.check_in_time;
  await h.actions().saveAttendanceRecord(serviceId, h.attendanceForm(id(12), { check_in_time: '2026-10-25T09:12:34' }));
  assert.equal(row.check_in_time, before);
});

test('history loading reads beyond API result pages and never labels current unrecorded people as historical absences', async () => {
  const h = harness();
  for (let index = 0; index < 505; index++) h.record(id(1000 + index), 'present');
  const rows = await h.rows(); assert.equal(rows.length, 507);
  const summary = h.load('app/portal/attendance/types.ts').getAttendanceSummary(rows);
  assert.equal(summary.present, 505); assert.equal(summary.unrecorded, 2); assert.equal(summary.totalEligible, 2);
});

test('dependency lookup failures fail closed and invalid source attendance never becomes inferred absence', async () => {
  const h = harness({status:'scheduled', failTable: 'financial_contributions' });
  await assert.rejects(h.load('app/portal/services/actions.ts').updateService(serviceId, h.serviceForm({ church_branch_id: otherBranch })), /Unable to verify/);
  assert.equal(h.db.services[0].church_branch_id, branch);
  const corrupt = harness(); corrupt.record(id(11), 'unsupported');
  await assert.rejects(corrupt.rows(), /unsupported status/);
});

test('host-only recorder records cross-branch manual and QR attendance without changing membership', async () => {
  for (const method of ['manual', 'qr']) {
    const h = harness({ branchIds: [branch], permissions: ['attendance.record'] });
    h.db.members[1].phone_number = 'PRIVATE';
    const before = JSON.stringify(h.db.members);
    if (method === 'manual') await h.actions().saveAttendanceRecord(serviceId, h.attendanceForm(id(12)));
    else await h.actions().recordQrAttendance(serviceId, id(12));
    assert.equal(h.db.attendance_records[0].service_id, serviceId);
    assert.equal(h.db.attendance_records[0].member_id, id(12));
    assert.equal(JSON.stringify(h.db.members), before);
    assert.equal(h.db.attendance_records.length, 1);
    const duplicate = await h.actions().recordQrAttendance(serviceId, id(12));
    assert.equal(duplicate.outcome, 'duplicate');
  }
});

test('cross-branch identity lookup is host-authorized, minimal and includes inactive and excludes archived people', async () => {
  const h = harness({ branchIds: [branch], permissions: ['attendance.record'] });
  Object.assign(h.db.members[1], { email: 'PRIVATE', phone_number: 'PRIVATE', church_branches: { name: 'Other branch' } });
  const matches = await h.actions().searchAttendanceMembers(serviceId, 'Transferred', otherBranch);
  assert.equal(matches.length, 1);
  assert.equal((await h.actions().searchAttendanceMembers(serviceId, 'Transferred', branch)).length, 0);
  assert.equal((await h.actions().searchAttendanceMembers(serviceId, 'Transferred', '')).length, 0);
  assert.equal(matches[0].homeBranchName, 'Other branch');
  assert.ok(!JSON.stringify(matches).includes('PRIVATE'));
  const selection = h.events.find(event => event.table === 'members').columns;
  assert.ok(!/email|phone|address|birth|account/.test(selection));
  assert.equal((await h.actions().searchAttendanceMembers(serviceId, 'Archived', branch)).length, 0);
  const returning = await h.actions().searchAttendanceMembers(serviceId, 'Inactive', branch);
  assert.equal(returning.length, 1); assert.equal(returning[0].memberStatus, 'inactive');
  const foreign = harness({ branchIds: [otherBranch], permissions: ['attendance.record'] });
  await assert.rejects(foreign.actions().searchAttendanceMembers(serviceId, 'Current', branch), /outside your branch/);
  await assert.rejects(foreign.actions().recordQrAttendance(serviceId, id(11)), /outside your branch/);
  assert.equal(foreign.events.some(e => e.table === 'members'), false);
  const labels = h.load('app/portal/attendance/types.ts');
  assert.equal(labels.isVisitingMember(otherBranch, branch), true);
  assert.equal(labels.isVisitingMember(branch, branch), false);
});


test('inactive returners can receive home/cross-branch manual and QR attendance without membership changes', async () => {
  for (const method of ['manual', 'qr']) for (const home of [branch, otherBranch]) {
    const h = harness({ branchIds: [branch], permissions: ['attendance.record'] });
    const member = h.db.members.find(m => m.id === id(14)); member.church_branch_id = home;
    const before = JSON.stringify(h.db.members);
    if (method === 'manual') await h.actions().saveAttendanceRecord(serviceId, h.attendanceForm(member.id));
    else {
      const result = await h.actions().recordQrAttendance(serviceId, member.id);
      assert.equal(result.memberStatus, 'inactive'); assert.equal(result.visitingMember, home !== branch);
    }
    assert.equal(JSON.stringify(h.db.members), before);
    assert.equal(h.db.attendance_records[0].service_id, serviceId);
    assert.equal(h.db.attendance_records[0].member_id, member.id);
    const row = (await h.rows()).find(r => r.member.id === member.id);
    assert.ok(row.attendance); assert.equal(row.member.memberStatus, 'inactive');
    assert.equal(h.events.some(e => e.table === 'members' && e.operation !== 'read'), false);
  }
  for (const method of ['manual', 'qr']) {
    const h = harness({ branchIds: [otherBranch], permissions: ['attendance.record'] });
    await assert.rejects(method === 'manual' ? h.actions().saveAttendanceRecord(serviceId, h.attendanceForm(id(14))) : h.actions().recordQrAttendance(serviceId, id(14)), /outside your branch/);
    assert.equal(h.db.attendance_records.length, 0);
  }
});

test('inactive returning members are selectable and clearly identified without offering archived new attendance', async () => {
  const h = harness(); const rows = await h.rows();
  assert.equal(rows.find(r => r.member.id === id(14)).isCurrentlyEligible, true);
  assert.equal(rows.some(r => r.member.id === id(13)), false);
  const page = await h.page();
  const html = renderToStaticMarkup(page);
  assert.match(html, /Attendance QR camera/);
  assert.match(html, /Record attendance manually/);
  assert.doesNotMatch(html, /Save Attendance|Physical Check-ins/);
  const { findElement } = require('./helpers/client-hooks.cjs');
  const scanner = findElement(page, element => element.type.name === 'QrAttendanceScanner');
  const manual = renderToStaticMarkup(scanner.props.manualEntry);
  assert.match(manual, /Visiting Members/);
  assert.match(manual, />Visitors</);
  assert.doesNotMatch(manual, /non-archived Active or Inactive member|Method: Manual/);
  assert.match(manual, /aria-label="AM or PM"/);
  assert.doesNotMatch(manual, /Check-in Time \(Manila\)/);
  assert.match(manual, /Save Attendance/);
});

test('visitor check-in requires attendance permission and an ongoing service in scope', async () => {
 const form = new FormData();
 form.set('visitor_name', ' Guest Visitor ');
 form.set('check_in_time', '09:30');
 await assert.rejects(harness({ permissions: ['attendance.view'] }).actions().saveVisitorAttendance(serviceId, id(500), form), denied);
 for (const options of [{ status: 'scheduled' }, { branchIds: [otherBranch] }]) {
   const h = harness(options);
   assert.ok((await h.actions().saveVisitorAttendance(serviceId, id(500), form)).error);
   assert.ok(!h.events.some(event => event.operation === 'record_visitor_attendance'));
 }
 const h = harness();
 assert.equal((await h.actions().saveVisitorAttendance(serviceId, id(500), form)).success, true);
 const call = h.events.find(event => event.operation === 'record_visitor_attendance');
 assert.equal(call.args.p_visitor_name, 'Guest Visitor');
 assert.equal(call.args.p_check_in_time, '2026-10-25T01:30:00.000Z');
 assert.equal(call.args.p_actor_id, id(50));
});

test('the visiting member tab submits Present without a status picker', () => {
 const { clientHooks, findElement } = require('./helpers/client-hooks.cjs');
 const view = clientHooks('app/portal/attendance/AttendanceView.tsx');
 const props = { serviceId, serviceBranchId: branch, rows: [], canRecord: true, canCorrect: false, manualOnly: true };
 const initial = view.render(props);
 findElement(initial, element => element.props.children === 'Visiting Members').props.onClick();
 const visiting = view.render(props);
 const status = findElement(visiting, element => element.props.name === 'attendance_status');
 assert.equal(status.props.type, 'hidden');
 assert.equal(status.props.value, 'present');
 assert.equal(findElement(visiting, element => element.props.label === 'Attendance Status'), undefined);
});


test('effective status follows the Manila start boundary and terminal states are authoritative', () => {
 const api=harness().load('app/portal/services/lifecycle.ts');
 const service={status:'scheduled',serviceDate:'2026-11-08',startTime:'09:00:00'};
 assert.equal(api.effectiveServiceStatus(service,new Date('2026-11-08T00:59:59Z')),'scheduled');
 assert.equal(api.effectiveServiceStatus(service,new Date('2026-11-08T01:00:00Z')),'ongoing');
 assert.equal(api.effectiveServiceStatus({...service,status:'ongoing'},new Date('2026-11-08T00:59:59Z')),'scheduled');
 for(const status of ['completed','cancelled']) assert.equal(api.effectiveServiceStatus({...service,status},new Date('2026-01-01T00:00:00Z')),status);
 assert.equal(api.effectiveServiceStatus({...service,startTime:null},new Date('2026-11-07T16:00:00Z')),'ongoing');
});
test('creation derives Scheduled/Ongoing and rejects every supplied manual lifecycle state',async()=>{
 for(const [date,status] of [['2026-10-26','scheduled'],['2026-10-25','ongoing']]){
  const h=harness();await assert.rejects(h.load('app/portal/services/actions.ts').createService(h.serviceForm({service_date:date})),/redirect:/);
  assert.equal(h.db.services.at(-1).status,status);
 }
 for(const status of ['scheduled','ongoing','completed','cancelled']){
  const h=harness();await assert.rejects(h.load('app/portal/services/actions.ts').createService(h.serviceForm({status})),/state is automatic/);assert.equal(h.db.services.length,1);
 }
});
test('only future scheduling edits are allowed; rescheduling may immediately start; submit rechecks elapsed time',async()=>{
 for(const status of ['ongoing','completed','cancelled']){
  const h=harness({status});await assert.rejects(h.load('app/portal/services/actions.ts').updateService(serviceId,h.serviceForm({name:'tamper'})),/already started|terminal/);
 }
 for(const [date,expected] of [['2026-10-27','scheduled'],['2026-10-25','ongoing']]){
  const h=harness({status:'scheduled'});await assert.rejects(h.load('app/portal/services/actions.ts').updateService(serviceId,h.serviceForm({service_date:date})),/redirect:/);assert.equal(h.db.services[0].status,expected);
 }
 const race=harness({status:'scheduled',startsDuringSubmit:true});await assert.rejects(race.load('app/portal/services/actions.ts').updateService(serviceId,race.serviceForm({church_branch_id:otherBranch})),/already started/);assert.equal(race.events.some(e=>e.operation==='update'),false);
 const noPermission=harness({status:'scheduled',permissions:[]});await assert.rejects(noPermission.load('app/portal/services/actions.ts').updateService(serviceId,noPermission.serviceForm()),/access-denied/);
});
test('all final Attendance statuses work only while Ongoing; removed status is rejected and missing rows are not Absent',async()=>{
 for(const status of ['present','excused','absent']){
  const h=harness();await h.actions().saveAttendanceRecord(serviceId,h.attendanceForm(id(11),{attendance_status:status,check_in_time:''}));
  assert.equal(h.db.attendance_records[0].attendance_status,status);assert.equal(h.db.attendance_records[0].check_in_time===null,status!=='present');
 }
 const invalid=harness();await assert.rejects(invalid.actions().saveAttendanceRecord(serviceId,invalid.attendanceForm(id(11),{attendance_status:['la','te'].join('')})),/valid attendance status/);
 const h=harness();h.record(id(11),'absent');const summary=h.load('app/portal/attendance/types.ts').getAttendanceSummary(await h.rows());assert.equal(summary.absent,1);assert.equal(summary.unrecorded,1);assert.equal(summary.totalCheckIns,0);
 for(const status of ['scheduled','completed','cancelled']){
  const closed=harness({status});const row=closed.record(id(11));await assert.rejects(closed.actions().saveAttendanceRecord(serviceId,closed.attendanceForm(id(11))),/read-only/);assert.equal(row.attendance_status,'present');
 }
});
test('Attendance landing groups ongoing first, keeps upcoming read-only and omits terminal Services',async()=>{
 const h=harness();
 for(const [n,status,date] of [[2,'scheduled','2026-10-26'],[3,'completed','2026-10-24'],[4,'cancelled','2026-10-24']]) h.db.services.push({...h.db.services[0],id:id(n+100),status,service_date:date,name:status+' fixture'});
 const wrapper=h.load('app/portal/attendance/page.tsx').default();const content=await wrapper.props.children.type(wrapper.props.children.props);const html=renderToStaticMarkup(content);
 assert.ok(html.indexOf('Ongoing Services')<html.indexOf('Upcoming Services'));
 assert.ok(html.includes(`href="/portal/services/${serviceId}/attendance"`) && html.includes('Oct 25, 2026'));
 assert.ok(!html.includes('Open Attendance') && !html.includes('Edit Service') && !html.includes('>Actions<'));
 assert.ok(html.includes('lucide-external-link'));
 assert.equal(html.includes('completed fixture'),false);assert.equal(html.includes('cancelled fixture'),false);
 const form=renderToStaticMarkup(React.createElement(h.load('app/portal/services/ServiceForm.tsx').ServiceForm,{branches:[],serviceTypes:[],action(){},submitLabel:'Save'}));
 assert.equal(form.includes('name="status"'),false);
});

test('retired attendance history links redirect to an accessible Services workspace', async () => {
 const h = harness({ permissions: ['attendance.view'] });
 const old = h.load('app/portal/services/history/page.tsx').default();
 await assert.rejects(old.props.children.type(old.props.children.props), /redirect:\/portal\/attendance$/);

 const staff = harness({ permissions: ['services.view', 'attendance.view'] });
 for (const route of ['services/history', 'attendance']) {
   const landing = staff.load(`app/portal/${route}/page.tsx`).default();
   await assert.rejects(landing.props.children.type(landing.props.children.props), /redirect:\/portal\/services$/);
 }

 const denied = harness({ permissions: ['services.view'] });
 const history = denied.load('app/portal/services/history/page.tsx').default();
 await assert.rejects(history.props.children.type(history.props.children.props), /access-denied/);
});

test('scheduled-edit form action returns a clean expected error after start, without mutating the Service',async()=>{
 const h=harness({status:'scheduled'});h.setNow('2026-10-27T02:00:00Z');
 const result=await h.load('app/portal/services/actions.ts').updateServiceFormAction(serviceId,h.serviceForm());assert.match(result.error,/already started/);assert.equal(h.events.some(e=>e.operation==='update'),false);
});

test('QR success returns only scanner identity and attendance data; invalid payload cannot write',async()=>{
 const h=harness();const result=await h.actions().recordQrAttendance(serviceId,id(11));
 assert.equal(result.outcome,'recorded');assert.equal(result.attendanceStatus,'present');assert.ok(result.memberName);
 assert.ok(Object.keys(result).every(key=>['outcome','recordId','memberName','memberStatus','homeBranchName','visitingMember','attendanceStatus','checkInTime'].includes(key)));
 const before=h.db.attendance_records.length;await assert.rejects(h.actions().recordQrAttendance(serviceId,'not-a-member-qr'),/not a valid/);assert.equal(h.db.attendance_records.length,before);
});

test('completion preview counts and final action preserve existing/visiting records and fill current host missing roster',async()=>{
 const h=harness();const current=h.record(id(11),'excused'),visitor=h.record(id(12),'present');
 const actions=h.load('app/portal/services/actions.ts');const summary=await actions.previewServiceCompletion(serviceId);
 assert.deepEqual({...summary},{name:'Worship',serviceDate:'2026-10-25',branchName:'Service branch',present:1,excused:1,absent:0,missing:1});
 const result=await actions.finishService(serviceId,'completed');assert.equal(result.generatedAbsent,1);
 assert.equal(h.db.services[0].status,'completed');assert.equal(current.attendance_status,'excused');assert.equal(visitor.attendance_status,'present');assert.equal(h.db.attendance_records.find(a=>a.member_id===id(14)).attendance_status,'absent');assert.equal(h.db.attendance_records.some(a=>a.member_id===id(13)),false);
 await assert.rejects(actions.finishService(serviceId,'completed'),/cannot return/);
});
test('completion preview enforces update permission, active account and host branch',async()=>{
 for(const options of [{permissions:['attendance.record']},{archivedAccount:true},{branchIds:[otherBranch]}]){
  const h=harness(options);await assert.rejects(h.load('app/portal/services/actions.ts').previewServiceCompletion(serviceId),/redirect:|access|assigned/);assert.equal(h.db.attendance_records.length,0);
 }
});

test('deleting a service requires delete permission and branch access and retains its contributions', async () => {
 const actionsPath = 'app/portal/services/actions.ts';
 await assert.rejects(harness({ permissions: ['services.update'] }).load(actionsPath).deleteService(serviceId), denied);
 const foreign = harness({ permissions: ['services.delete'], branchIds: [otherBranch] });
 assert.match((await foreign.load(actionsPath).deleteService(serviceId)).error, /access/);
 assert.equal(foreign.events.some(event => event.operation === 'delete'), false);
 const allowed = harness({ permissions: ['services.delete'] });
 allowed.record(id(11));
 allowed.db.financial_contributions.push({ id: id(200), amount: 500, service_id: serviceId });
 assert.equal((await allowed.load(actionsPath).deleteService(serviceId)).success, true);
 assert.equal(allowed.db.services.length, 0);
 assert.equal(allowed.db.attendance_records.length, 0);
 assert.deepEqual(allowed.db.financial_contributions, [{ id: id(200), amount: 500, service_id: null, deleted_service_name: 'Worship' }]);
 assert.ok(allowed.events.some(event => event.revalidate === '/portal/services'));
 assert.ok(allowed.events.some(event => event.revalidate === '/portal/contributions'));
});

test('completed service deletion is rejected before writing and detail hides the delete action', async () => {
 const h=harness({status:'completed',permissions:['services.view','services.delete']});
 h.record(id(11));
 const result=await h.load('app/portal/services/actions.ts').deleteService(serviceId);
 assert.match(result.error,/Completed services cannot be permanently deleted/);
 assert.equal(h.events.some(event=>event.operation==='delete'),false);
 assert.equal(h.db.attendance_records.length,1);
 const wrapper=h.load('app/portal/services/[serviceId]/page.tsx').default({params:Promise.resolve({serviceId})});
 const html=renderToStaticMarkup(await wrapper.props.children.type(wrapper.props.children.props));
 assert.doesNotMatch(html,/Delete service/);
});

test('cancellation keeps member check-ins and refreshes follow-up and attendance calculations', async () => {
 const h=harness();const before={...h.record(id(11))};
 await h.load('app/portal/services/actions.ts').finishService(serviceId,'cancelled');
 assert.equal(h.db.services[0].status,'cancelled');
 assert.deepEqual(h.db.attendance_records,[before]);
 const {portalInvalidationTags}=h.load('lib/portal-invalidation.ts');
 for(const tag of ['portal:attendance','portal:inactivity','portal:reports','portal:follow-ups'])assert.ok(portalInvalidationTags('/portal/services').includes(tag));
});

test('service list only exposes completed Present totals, with no raw-count fallback', async () => {
 const h=harness({permissions:['services.view','attendance.view']});
 h.db.services[0].present_count=99;h.record(id(11));
 for(const [n,status] of [[301,'completed'],[302,'cancelled']])h.db.services.push({...h.db.services[0],id:id(n),status,present_count:status==='completed'?4:99});
 const wrapper=h.load('app/portal/services/page.tsx').default();
 const page=await wrapper.props.children.type(wrapper.props.children.props);
 const {findElement}=require('./helpers/client-hooks.cjs');
 const table=findElement(page,e=>e.type.name==='ServicesTable');
 assert.equal(table.props.services.find(s=>s.status==='completed').presentCount,4);
 assert.ok(table.props.services.filter(s=>s.status!=='completed').every(s=>s.presentCount===undefined));
});

test('service Contributions tab requires contribution access and shows only linked records from the service branch', async () => {
 const { findElement } = require('./helpers/client-hooks.cjs');
 async function open(h) {
   const wrapper = h.load('app/portal/services/[serviceId]/page.tsx').default({
     params: Promise.resolve({ serviceId }), searchParams: Promise.resolve({ tab: 'contributions' }),
   });
   return wrapper.props.children.type(wrapper.props.children.props);
 }
 const denied = harness({ permissions: ['services.view', 'attendance.view'] });
 const deniedPage = await open(denied);
 assert.equal(findElement(deniedPage, element => element.type.name === 'ServiceRecordsTabs').props.activeTab, 'attendance');
 const singleTab = renderToStaticMarkup(deniedPage);
 assert.match(singleTab, /Recorded Present check-ins/);
 assert.doesNotMatch(singleTab, /aria-label="Service records"/);
 assert.equal(denied.events.some(event => event.table === 'financial_contributions'), false);

 const allowed = harness({ permissions: ['services.view', 'contributions.view'] });
 allowed.db.financial_contributions.push(
   { id: id(200), church_branch_id: branch, service_id: serviceId, amount: 500, contribution_date: '2026-10-25', contribution_type: 'tithe', contributor_type: 'visitor', visitor_name: 'Linked contributor' },
   { id: id(201), church_branch_id: otherBranch, service_id: serviceId, amount: 600, contribution_date: '2026-10-25', contribution_type: 'tithe', contributor_type: 'visitor', visitor_name: 'Outside branch' },
   { id: id(202), church_branch_id: branch, service_id: null, amount: 700, contribution_date: '2026-10-25', contribution_type: 'tithe', contributor_type: 'visitor', visitor_name: 'Unlinked contributor' },
 );
 const panel = findElement(await open(allowed), element => element.type.name === 'ServiceContributions');
 const html = renderToStaticMarkup(await panel.type(panel.props));
 assert.match(html, /Linked contributor/);
 assert.match(html, /Search contributors/);
 assert.match(html, /Total contributions/);
 assert.match(html, /Service contributions/);
 assert.doesNotMatch(html, /Outside branch|Unlinked contributor/);
 const filtered = renderToStaticMarkup(await panel.type({ ...panel.props, search: 'missing' }));
 assert.match(filtered, /No matching contributors/);
 assert.match(filtered, /500\.00/);
});

test('manual service contribution ignores submitted service, branch and date overrides', async () => {
 const h = harness({ permissions: ['services.view', 'contributions.create'], branchIds: [branch] });
 const form = new FormData();
 for (const [key, value] of Object.entries({
   contributor_type: 'anonymous', service_id: id(999), church_branch_id: otherBranch,
   contribution_type: 'tithe', amount: '500.00', contribution_date: '2026-10-24', payment_method: 'cash',
 })) form.set(key, value);
 const saved = await h.load('app/portal/contributions/actions.ts').createServiceContribution(serviceId, null, form);
 assert.equal(saved.saved, true);
 assert.ok(h.events.some(event => event.revalidate === `/portal/services/${serviceId}/contributions`));
 assert.equal(h.db.financial_contributions[0].service_id, serviceId);
 assert.equal(h.db.financial_contributions[0].church_branch_id, branch);
 assert.equal(h.db.financial_contributions[0].contribution_date, h.db.services[0].service_date);
});

test('service attendance tab lists only present attendees for that service', async () => {
 const h = harness({ permissions: ['services.view', 'attendance.view'] });
 Object.assign(h.record(id(11)), { member: { first_name: 'Present', last_name: 'Visitor' } });
 Object.assign(h.record(id(12), 'absent'), { member: { first_name: 'Absent', last_name: 'Visitor' } });
 Object.assign(h.record(id(14)), { service_id: id(999), member: { first_name: 'Other', last_name: 'Visitor' } });
 const wrapper = h.load('app/portal/services/[serviceId]/page.tsx').default({ params: Promise.resolve({ serviceId }) });
 const html = renderToStaticMarkup(await wrapper.props.children.type(wrapper.props.children.props));
 assert.match(html, /Search present attendees/);
 assert.doesNotMatch(html, /Manage Attendance/);
 assert.match(html, /Present Visitor/);
 assert.doesNotMatch(html, /Absent Visitor|Other Visitor/);
});

test('old service attendance links forward to recording, and completed services open their details tab', async () => {
 const params = Promise.resolve({ serviceId });
 const h = harness({ status: 'completed', permissions: ['attendance.view', 'services.view'] });
 const legacy = h.load('app/portal/attendance/[serviceId]/page.tsx').default({ params });
 await assert.rejects(legacy.props.children.type(legacy.props.children.props), new RegExp(`redirect:/portal/services/${serviceId}/attendance$`));
 const recording = h.load('app/portal/services/[serviceId]/attendance/page.tsx').default({ params });
 await assert.rejects(recording.props.children.type(recording.props.children.props), new RegExp(`redirect:/portal/services/${serviceId}\\?tab=attendance$`));
});

test('service detail requires service view and branch scope, and preserves permission-gated management controls', async () => {
 const page='app/portal/services/[serviceId]/page.tsx';
 const htmlFor=async h=>{const wrapper=h.load(page).default({params:Promise.resolve({serviceId})});return renderToStaticMarkup(await wrapper.props.children.type(wrapper.props.children.props));};
 const view=harness({permissions:['services.view']});
 const html=await htmlFor(view);
 assert.ok(html.includes('Worship') && html.includes('Sunday Morning'));
 assert.ok(!html.includes('Edit Service') && !html.includes('Cancel Service') && !html.includes('Manage Attendance'));
 for(const options of [{permissions:[]},{permissions:['services.view'],branchIds:[otherBranch]},{permissions:['services.view'],archivedAccount:true}]) await assert.rejects(htmlFor(harness(options)),/access-denied|not-found/);
 const manager=harness({permissions:['services.view','services.update','attendance.view','attendance.record']});
 manager.record(id(11),'present');manager.record(id(12),'excused');manager.record(id(13),'absent');
 manager.db.services[0].ended_at='2026-10-25T03:30:00Z';
 const manage=await htmlFor(manager);
 assert.ok(manage.includes('Recorded Present check-ins') && manage.includes('>1</dd>') && manage.includes('2h 30m'));
 assert.ok(!html.includes('Attended (Present)'));
 assert.ok(manage.includes('Cancel Service') && manage.includes('Manage Attendance'));
 assert.match(manage, new RegExp(`href="/portal/services/${serviceId}/attendance"`));
});
