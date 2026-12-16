/* eslint-disable @typescript-eslint/no-require-imports -- Real PostgreSQL policy and transaction tests. */
const test = require('node:test');
const assert = require('node:assert/strict');
const { spawnSync, spawn } = require('node:child_process');
const { randomUUID } = require('node:crypto');
const { readFileSync } = require('node:fs');
const { loadTypeScript } = require('./helpers/load-typescript.cjs');

test('completed-service attendance and retention policy in disposable PostgreSQL', { skip: !process.env.UPC_FINALIZATION_TEST_PG_PORT }, async t => {
  const db = 'upc_retention_' + randomUUID().replaceAll('-', '');
  const id = n => `00000000-0000-0000-0000-${String(n).padStart(12, '0')}`;
  const args = database => ['-X', '-w', '-qAt', '-h', '127.0.0.1', '-p', process.env.UPC_FINALIZATION_TEST_PG_PORT, '-U', 'postgres', '-d', database, '-v', 'ON_ERROR_STOP=1'];
  function sql(source, fail = false, database = db) {
    const result = spawnSync('psql', args(database), { input: source, encoding: 'utf8', timeout: 20000 });
    if (result.error) throw result.error;
    if (fail) { assert.notEqual(result.status, 0, 'statement should fail'); return result.stderr; }
    assert.equal(result.status, 0, result.stderr);
    return result.stdout.trim();
  }
  const migration = file => readFileSync('supabase/migrations/' + file + '.sql', 'utf8');
  const reportSql = `SELECT get_reports_analytics(ARRAY['${id(1)}'::uuid], '2026-10-01', '2026-10-25', 'week', '2026-10-26');`;
  const report = () => JSON.parse(sql(reportSql));
  const monitoring = () => JSON.parse(sql(`SELECT compute_member_monitoring(ARRAY['${id(1)}'::uuid], '2026-10-26');`));
  function worker(source) {
    const child = spawn('psql', args(db));
    let output = '', error = '', ready;
    const started = new Promise(resolve => { ready = resolve; });
    child.stdout.on('data', data => { output += data; if (output.includes('ready')) ready(); });
    child.stderr.on('data', data => { error += data; });
    const done = new Promise(resolve => child.on('close', code => { ready(); resolve({ code, output, error }); }));
    child.stdin.end(source);
    return { started, done };
  }
  sql('CREATE DATABASE ' + db, false, 'postgres');
  try {
    sql(readFileSync('tests/fixtures/analytics.sql', 'utf8'));
    sql(`TRUNCATE attendance_records, financial_contributions, baptism_records, member_follow_ups, members, services;
      CREATE TABLE service_types(key text PRIMARY KEY);
      INSERT INTO service_types VALUES ('sunday_morning');
      ALTER TABLE services ADD COLUMN name text DEFAULT 'Sunday Worship', ADD COLUMN start_time time DEFAULT '09:00', ADD COLUMN updated_at timestamptz DEFAULT now();
      ALTER TABLE members ADD COLUMN first_name text DEFAULT 'Maria', ADD COLUMN middle_name text, ADD COLUMN last_name text DEFAULT 'Santos';
      ALTER TABLE attendance_records ADD COLUMN method text DEFAULT 'manual', ADD COLUMN recorded_by uuid, ADD COLUMN check_in_time timestamptz;
      ALTER TABLE financial_contributions ADD COLUMN service_id uuid REFERENCES services(id) ON DELETE RESTRICT;
      CREATE TABLE profiles(id uuid PRIMARY KEY, archived_at timestamptz);
      CREATE TABLE roles(id uuid PRIMARY KEY, key text, is_active boolean);
      CREATE TABLE permissions(id uuid PRIMARY KEY, key text UNIQUE, description text, is_active boolean);
      CREATE TABLE user_roles(user_id uuid, role_id uuid);
      CREATE TABLE role_permissions(role_id uuid, permission_id uuid);
      CREATE TABLE user_branch_access(user_id uuid, church_branch_id uuid);
      INSERT INTO profiles VALUES ('${id(50)}', NULL);
      INSERT INTO roles VALUES ('${id(60)}', 'custom_staff', true);
      INSERT INTO user_roles VALUES ('${id(50)}', '${id(60)}');
      INSERT INTO user_branch_access VALUES ('${id(50)}', '${id(1)}');
      INSERT INTO permissions(id,key,is_active) VALUES ('${id(61)}','services.update',true),('${id(62)}','follow_ups.view',true),('${id(63)}','inactivity.view',true),('${id(64)}','contributions.view',true);
      INSERT INTO role_permissions SELECT '${id(60)}',id FROM permissions;
      INSERT INTO members(id,church_branch_id,is_archived,member_status,created_at) VALUES ('${id(11)}','${id(1)}',false,'active','2026-09-01');
      UPDATE church_branches SET inactivity_threshold_weeks=2 WHERE id='${id(1)}';
      INSERT INTO services(id,church_branch_id,service_date,service_type,status) VALUES
        ('${id(100)}','${id(1)}','2026-10-05','sunday_morning','completed'),
        ('${id(101)}','${id(1)}','2026-10-12','sunday_morning','completed'),
        ('${id(105)}','${id(1)}','2026-10-19','sunday_morning','completed'),
        ('${id(102)}','${id(1)}','2026-10-19','sunday_morning','ongoing'),
        ('${id(103)}','${id(1)}','2026-10-20','sunday_morning','scheduled'),
        ('${id(104)}','${id(1)}','2026-10-21','sunday_morning','cancelled');
      INSERT INTO attendance_records(service_id,member_id,attendance_status) VALUES ('${id(100)}','${id(11)}','present');
      GRANT ALL ON ALL TABLES IN SCHEMA public TO service_role, authenticated;`);
    // Install the real baseline FK definitions, not test approximations.
    const baseline = migration('20261104060000_current_state_baseline');
    for (const name of ['attendance_records_service_id_member_id_key', 'attendance_records_member_id_fkey', 'attendance_records_service_id_fkey', 'services_church_branch_id_fkey', 'services_service_type_fkey']) {
      const statement = baseline.match(new RegExp('ALTER TABLE ONLY "public"\\."[^"]+"\\s+ADD CONSTRAINT "' + name + '"[^;]+;'));
      assert.ok(statement, name);
      sql(statement[0]);
    }
    const accessFunction = migration('20261116090000_member_migrations').match(/CREATE FUNCTION public\.assert_member_migration_access[\s\S]*?END; \$\$;/)[0];
    sql(accessFunction);
    sql(migration('20261107090000_finalize_service_attendance'));
    sql(migration('20261109090000_service_end_time'));
    sql(migration('20261130110000_completed_service_counts'));
    sql(migration('20261203090000_dashboard_chart_breakdowns'));
    sql(migration('20261201091000_compact_inactivity_calendar'));
    sql(migration('20261203100000_follow_up_cases'));
    sql(migration('20261205091000_preserve_contributions_on_service_delete'));
    sql(migration('20261216090000_protect_completed_services'));

    await t.test('unfinished/cancelled Present records change neither analytics, eligible weeks, inactivity nor AI input', () => {
      const before = report(), beforeMonitoring = monitoring();
      sql(`INSERT INTO attendance_records(service_id,member_id,attendance_status) SELECT id,'${id(11)}','present' FROM services WHERE status<>'completed';`);
      assert.deepEqual(report(), before);
      assert.deepEqual(monitoring(), beforeMonitoring);
      const totals = before.attendance.find(row => row.branchId === null);
      assert.equal(totals.completedServices, 3);
      assert.equal(totals.physicalCheckIns, 1);
      assert.equal(totals.averagePerService, 0.33, 'two zero-attendance completed services remain in denominator');
      assert.equal(beforeMonitoring[0].consecutiveAbsentWeeks, 2);
      assert.equal(beforeMonitoring[0].recentEligibleWeeks, 3);
      assert.equal(beforeMonitoring[0].recentAttendedWeeks, 1);
      assert.ok(Math.abs(beforeMonitoring[0].recentAttendanceRate - 100 / 3) < 0.01);
      assert.equal(beforeMonitoring[0].needsFollowUp, true, 'unfinished Present cannot reset absence');
      const { assembleAnalytics } = loadTypeScript('lib/analytics/assemble.ts');
      const { buildDecisionSupportInput } = loadTypeScript('lib/ai/input.ts');
      const input = aggregates => buildDecisionSupportInput(assembleAnalytics({ aggregates,
        branches: [{ id: id(1), name: 'Main', code: 'A', isActive: true, inactivityThresholdWeeks: 2 }], inactivity: monitoring(),
        range: { from: '2026-10-01', to: '2026-10-25', timeZone: 'Asia/Manila' }, grouping: 'week', asOfDate: '2026-10-26' }), 'one_accessible_branch');
      assert.deepEqual(JSON.parse(JSON.stringify(input(report()))), JSON.parse(JSON.stringify(input(before))));
      assert.equal(input(report()).attendance.physicalCheckIns, 1);
      assert.equal(input(report()).attendance.completedServices, 3);
      sql(`SET ROLE service_role; SELECT sync_member_follow_up_cases('${id(50)}',ARRAY['${id(1)}'::uuid],'follow_ups.view');`);
      assert.equal(sql(`SELECT count(*) FROM member_follow_up_cases WHERE member_id='${id(11)}' AND closed_at IS NULL;`), '1');
    });

    await t.test('non-completed services alone cannot create eligible weeks or follow-up cases', () => {
      const output = sql(`BEGIN;
        DELETE FROM member_follow_up_cases; DELETE FROM member_follow_up_signals;
        INSERT INTO members(id,church_branch_id,is_archived,member_status,created_at) VALUES('${id(12)}','${id(2)}',false,'active','2026-09-01');
        INSERT INTO services(id,church_branch_id,service_date,service_type,status) SELECT gen_random_uuid(),'${id(2)}',d,'sunday_morning',s FROM (VALUES('2026-10-05'::date,'cancelled'),('2026-10-12'::date,'ongoing'),('2026-10-19'::date,'scheduled')) x(d,s);
        SELECT reconcile_member_follow_up_signals(compute_member_monitoring(ARRAY['${id(2)}'::uuid],'2026-10-26'));
        SELECT count(*) FROM member_follow_up_cases WHERE member_id='${id(12)}'; ROLLBACK;`);
      assert.equal(output, '0');
    });

    await t.test('cancelling retains check-ins and excludes the service from analytics and monitoring', () => {
      const before = report();
      sql(`SET ROLE service_role; UPDATE services SET status='cancelled' WHERE id='${id(102)}';`);
      assert.equal(sql(`SELECT count(*) FROM attendance_records WHERE service_id='${id(102)}';`), '1');
      assert.deepEqual(report(), before);
      assert.equal(monitoring()[0].consecutiveAbsentWeeks, 2);
    });

    await t.test('completed deletion and every status reversal fail for owner, server and authenticated roles, including legacy null end times', () => {
      assert.equal(sql(`SELECT ended_at IS NULL FROM services WHERE id='${id(100)}';`), 't');
      for (const role of ['postgres', 'service_role', 'authenticated']) {
        assert.match(sql(`SET ROLE ${role}; DELETE FROM services WHERE id='${id(100)}';`, true), /Completed services cannot be permanently deleted/);
        for (const status of ['scheduled', 'ongoing', 'cancelled']) {
          assert.match(sql(`SET ROLE ${role}; UPDATE services SET status='${status}', ended_at=NULL WHERE id='${id(100)}';`, true), /cannot be reverted or cancelled/);
        }
      }
      assert.equal(sql(`SELECT count(*) FROM attendance_records WHERE service_id='${id(100)}';`), '1');
    });

    await t.test('parent FKs restrict branch/type deletion; the guard also rejects an actual cascade', () => {
      assert.match(sql(`DELETE FROM church_branches WHERE id='${id(1)}';`, true), /foreign key constraint/);
      assert.match(sql(`DELETE FROM service_types WHERE key='sunday_morning';`, true), /foreign key constraint/);
      assert.match(sql(`BEGIN; ALTER TABLE services DROP CONSTRAINT services_service_type_fkey;
        ALTER TABLE services ADD CONSTRAINT test_cascade FOREIGN KEY(service_type) REFERENCES service_types(key) ON DELETE CASCADE;
        DELETE FROM service_types WHERE key='sunday_morning'; COMMIT;`, true), /Completed services cannot be permanently deleted/);
      assert.equal(sql(`SELECT count(*) FROM services WHERE status='completed';`), '3');
    });

    await t.test('scheduled, ongoing and cancelled deletion cascades attendance while preserving contribution fields and service name', () => {
      for (const [n, status] of [[200, 'scheduled'], [201, 'ongoing'], [202, 'cancelled']]) {
        sql(`INSERT INTO services(id,church_branch_id,service_date,service_type,status,name) VALUES('${id(n)}','${id(1)}','2026-10-20','sunday_morning','${status}','Retained name');
          INSERT INTO attendance_records(service_id,member_id,attendance_status) VALUES('${id(n)}','${id(11)}','present');
          INSERT INTO financial_contributions(id,church_branch_id,member_id,contribution_date,amount,contribution_type,payment_method,service_id) VALUES('${id(n+100)}','${id(1)}','${id(11)}','2026-10-20',500.25,'tithe','cash','${id(n)}');
          SET ROLE service_role; DELETE FROM services WHERE id='${id(n)}';`);
        assert.equal(sql(`SELECT count(*) FROM attendance_records WHERE service_id='${id(n)}';`), '0');
        const contribution = JSON.parse(sql(`SELECT row_to_json(f) FROM financial_contributions f WHERE id='${id(n+100)}';`));
        assert.equal(contribution.amount, 500.25);
        assert.equal(contribution.member_id, id(11));
        assert.equal(contribution.church_branch_id, id(1));
        assert.equal(contribution.contribution_date, '2026-10-20');
        assert.equal(contribution.service_id, null);
        assert.equal(contribution.deleted_service_name, 'Retained name');
      }
    });

    await t.test('completion and deletion serialize: a completion winner cannot be deleted', async () => {
      sql(`INSERT INTO services(id,church_branch_id,service_date,service_type,status) VALUES('${id(210)}','${id(1)}','2026-10-20','sunday_morning','ongoing');`);
      const completing = worker(`BEGIN; SET ROLE service_role; SELECT finalize_service_attendance('${id(210)}','${id(50)}'); SELECT 'ready'; SELECT pg_sleep(0.5); COMMIT;`);
      await completing.started;
      const deleting = worker(`SET ROLE service_role; DELETE FROM services WHERE id='${id(210)}';`);
      const results = await Promise.all([completing.done, deleting.done]);
      assert.equal(results[0].code, 0, results[0].error);
      assert.notEqual(results[1].code, 0);
      assert.match(results[1].error, /Completed services cannot be permanently deleted/);
      assert.equal(sql(`SELECT status FROM services WHERE id='${id(210)}';`), 'completed');
      assert.equal(sql(`SELECT count(*) FROM attendance_records WHERE service_id='${id(210)}' AND attendance_status='absent';`), '1');
      assert.match(sql(`SET ROLE service_role; UPDATE services SET status='cancelled',ended_at=NULL WHERE id='${id(210)}';`, true), /cannot be reverted or cancelled/);
    });

    await t.test('when deletion wins, queued completion fails without creating orphan attendance', async () => {
      sql(`INSERT INTO services(id,church_branch_id,service_date,service_type,status) VALUES('${id(211)}','${id(1)}','2026-10-20','sunday_morning','ongoing');`);
      const deleting = worker(`BEGIN; SET ROLE service_role; DELETE FROM services WHERE id='${id(211)}'; SELECT 'ready'; SELECT pg_sleep(0.5); COMMIT;`);
      await deleting.started;
      const completing = worker(`SET ROLE service_role; SELECT finalize_service_attendance('${id(211)}','${id(50)}');`);
      const results = await Promise.all([deleting.done, completing.done]);
      assert.equal(results[0].code, 0, results[0].error);
      assert.notEqual(results[1].code, 0);
      assert.match(results[1].error, /Service not found/);
      assert.equal(sql(`SELECT count(*) FROM attendance_records WHERE service_id='${id(211)}';`), '0');
    });
  } finally {
    sql('DROP DATABASE ' + db + ' WITH (FORCE)', false, 'postgres');
  }
});
