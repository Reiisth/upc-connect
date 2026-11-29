/* eslint-disable @typescript-eslint/no-require-imports -- Real concurrent PostgreSQL transaction checks. */
const test = require('node:test');
const assert = require('node:assert/strict');
const { spawn, spawnSync } = require('node:child_process');
const { randomUUID } = require('node:crypto');
const { readFileSync, readdirSync } = require('node:fs');

const migration = '20261129090000_attendance_lock_contention.sql';
test('attendance writes share parent locks without racing completion or eligibility changes', {
  skip: !process.env.UPC_AUTHZ_TEST_PG_PORT,
}, async t => {
  const database = `upc_checkin_${randomUUID().replaceAll('-', '')}`;
  const id = n => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
  const args = db => ['-X', '-w', '-qAt', '-h', '127.0.0.1', '-p', process.env.UPC_AUTHZ_TEST_PG_PORT,
    '-U', 'postgres', '-d', db, '-v', 'ON_ERROR_STOP=1'];
  function sql(source, db = database, fail = false) {
    const result = spawnSync('psql', args(db), { input: source, encoding: 'utf8', maxBuffer: 2 * 1024 * 1024 });
    if (result.error) throw result.error;
    if (fail) { assert.notEqual(result.status, 0); return result.stderr; }
    assert.equal(result.status, 0, result.stderr);
    return result.stdout.trim();
  }
  const workers = new Set();
  function worker(source, held = false) {
    const name = `upc_checkin_${randomUUID().replaceAll('-', '')}`;
    const child = spawn('psql', args(database), { env: { ...process.env, PGAPPNAME: name } });
    workers.add(child);
    let output = '', error = '', settled = false, readyResolve, readyReject;
    const ready = new Promise((resolve, reject) => { readyResolve = resolve; readyReject = reject; });
    const timer = held ? setTimeout(() => readyReject(new Error('Transaction did not reach its test barrier.')), 15000) : null;
    child.stdout.on('data', chunk => {
      output += chunk;
      if (output.includes('transaction_ready')) { clearTimeout(timer); readyResolve(); }
    });
    child.stderr.on('data', chunk => { error += chunk; });
    child.on('error', readyReject);
    const done = new Promise(resolve => child.on('close', code => {
      workers.delete(child); settled = true; clearTimeout(timer);
      if (held && !output.includes('transaction_ready')) readyReject(new Error(error || 'Transaction exited before barrier.'));
      resolve({ code, output: output.trim(), error });
    }));
    if (held) child.stdin.write(`BEGIN;${source}\nSELECT 'transaction_ready';\n`);
    else child.stdin.end(source);
    return { name, ready, done, get settled() { return settled; }, commit() { child.stdin.end('COMMIT;\n'); } };
  }
  async function blocked(job) {
    for (let attempt = 0; attempt < 100; attempt++) {
      if (sql(`SELECT coalesce(bool_or(wait_event_type='Lock'),false) FROM pg_stat_activity WHERE application_name='${job.name}';`) === 't') return;
      if (job.settled) break;
      await new Promise(resolve => setTimeout(resolve, 20));
    }
    assert.fail('Expected the concurrent operation to wait for the in-flight transaction.');
  }
  const checkin = (service, member) => `SET ROLE service_role; INSERT INTO public.attendance_records(service_id,member_id,attendance_status,method,recorded_by) VALUES('${id(service)}','${id(member)}','present','qr','${id(50)}');`;
  const finish = service => `SET ROLE service_role; SELECT public.finalize_service_attendance('${id(service)}','${id(50)}',false);`;
  sql(`CREATE DATABASE ${database};`, 'postgres');
  try {
    sql(`DO $$BEGIN
      IF NOT EXISTS(SELECT 1 FROM pg_roles WHERE rolname='anon') THEN CREATE ROLE anon; END IF;
      IF NOT EXISTS(SELECT 1 FROM pg_roles WHERE rolname='authenticated') THEN CREATE ROLE authenticated; END IF;
      IF NOT EXISTS(SELECT 1 FROM pg_roles WHERE rolname='service_role') THEN CREATE ROLE service_role BYPASSRLS; END IF;
      END$$;
      CREATE SCHEMA auth; CREATE TABLE auth.users(id uuid PRIMARY KEY,email text,raw_user_meta_data jsonb);
      CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql AS $$SELECT nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;`);
    for (const file of readdirSync('supabase/migrations').filter(file => file.endsWith('.sql') && file !== migration).sort()) {
      sql(readFileSync(`supabase/migrations/${file}`, 'utf8'));
    }
    sql(`INSERT INTO auth.users VALUES('${id(50)}','writer@example.test','{}');
      INSERT INTO church_branches(id,name,code) VALUES('${id(1)}','Concurrency Branch','CON'),('${id(2)}','Other Branch','OTH');
      INSERT INTO roles(id,key,name,display_name,is_staff) VALUES('${id(60)}','completion_clerk','Completion Clerk','Completion Clerk',true);
      INSERT INTO permissions(key,name) VALUES('services.update','Update Services') ON CONFLICT(key) DO NOTHING;
      INSERT INTO role_permissions(role_id,permission_id) SELECT '${id(60)}',id FROM permissions WHERE key='services.update';
      INSERT INTO user_roles(user_id,role_id) VALUES('${id(50)}','${id(60)}');
      INSERT INTO user_branch_access(user_id,church_branch_id) VALUES('${id(50)}','${id(1)}');
      INSERT INTO service_types(key,name) VALUES('concurrency_test','Concurrency Test');
      INSERT INTO members(id,first_name,last_name,church_branch_id,member_status) SELECT
        ('00000000-0000-4000-8000-'||lpad(n::text,12,'0'))::uuid,'Member',n::text,'${id(1)}','active' FROM generate_series(11,15)n;
      INSERT INTO services(id,name,church_branch_id,service_date,start_time,service_type,status) SELECT
        ('00000000-0000-4000-8000-'||lpad(n::text,12,'0'))::uuid,'Concurrency Test','${id(1)}','2000-01-01','09:00','concurrency_test','ongoing'
        FROM generate_series(100,108)n;`);

    await t.test('baseline exclusive parent lock blocks an unrelated member check-in', async () => {
      const first = worker(checkin(100, 11), true); await first.ready;
      const started = performance.now();
      const second = await worker(`SET lock_timeout='500ms';${checkin(100, 12)}`).done;
      assert.notEqual(second.code, 0); assert.match(second.error, /lock timeout/);
      assert.equal(first.settled, false);
      console.log(JSON.stringify({ case: 'unrelated check-in baseline', milliseconds: Math.round(performance.now() - started), outcome: 'lock timeout' }));
      first.commit(); assert.equal((await first.done).code, 0);
    });
    sql(readFileSync(`supabase/migrations/${migration}`, 'utf8'));
    await t.test('different members can check in while the first transaction remains open', async () => {
      const first = worker(checkin(101, 11), true); await first.ready;
      const started = performance.now();
      const second = await worker(`SET lock_timeout='500ms';${checkin(101, 12)}`).done;
      assert.equal(second.code, 0, second.error); assert.equal(first.settled, false);
      console.log(JSON.stringify({ case: 'unrelated check-in optimized', milliseconds: Math.round(performance.now() - started), outcome: 'committed' }));
      first.commit(); assert.equal((await first.done).code, 0);
    });
    await t.test('same-member duplicate race retains the unique service/member constraint', async () => {
      const first = worker(checkin(102, 11), true); await first.ready;
      const second = worker(checkin(102, 11)); await blocked(second);
      first.commit(); assert.equal((await first.done).code, 0);
      const duplicate = await second.done; assert.notEqual(duplicate.code, 0); assert.match(duplicate.error, /duplicate key/);
      assert.equal(sql(`SELECT count(*) FROM attendance_records WHERE service_id='${id(102)}' AND member_id='${id(11)}';`), '1');
    });
    await t.test('completion waits for a committed in-flight Present before creating missing Absent rows', async () => {
      const scan = worker(checkin(103, 11), true); await scan.ready;
      const completion = worker(finish(103)); await blocked(completion);
      scan.commit(); assert.equal((await scan.done).code, 0);
      const result = await completion.done; assert.equal(result.code, 0, result.error);
      assert.equal(JSON.parse(result.output).generatedAbsent, 4);
      assert.equal(sql(`SELECT attendance_status FROM attendance_records WHERE service_id='${id(103)}' AND member_id='${id(11)}';`), 'present');
      assert.equal(sql(`SELECT count(*) FROM attendance_records WHERE service_id='${id(103)}';`), '5');
    });
    await t.test('a queued check-in cannot overwrite completion-generated absence', async () => {
      const completion = worker(finish(104), true); await completion.ready;
      const scan = worker(checkin(104, 11)); await blocked(scan);
      completion.commit(); assert.equal((await completion.done).code, 0);
      const result = await scan.done; assert.notEqual(result.code, 0); assert.match(result.error, /only while a Service is ongoing/);
      assert.equal(sql(`SELECT attendance_status FROM attendance_records WHERE service_id='${id(104)}' AND member_id='${id(11)}';`), 'absent');
    });
    await t.test('cancellation waits for check-in and then rejects further recording', async () => {
      const scan = worker(checkin(105, 11), true); await scan.ready;
      const cancel = worker(`SET ROLE service_role;UPDATE services SET status='cancelled' WHERE id='${id(105)}';`); await blocked(cancel);
      scan.commit(); assert.equal((await scan.done).code, 0); assert.equal((await cancel.done).code, 0);
      assert.match(sql(checkin(105, 12), database, true), /only while a Service is ongoing/);
    });
    await t.test('member eligibility stays locked through check-in and later archive is enforced', async () => {
      const scan = worker(checkin(106, 15), true); await scan.ready;
      const archive = worker(`UPDATE members SET is_archived=true WHERE id='${id(15)}';`); await blocked(archive);
      scan.commit(); assert.equal((await scan.done).code, 0); assert.equal((await archive.done).code, 0);
      assert.match(sql(checkin(107, 15), database, true), /non-archived Active or Inactive/);
    });
    await t.test('completed attendance is read-only and function execution grants remain closed', () => {
      assert.match(sql(`SET ROLE service_role;UPDATE attendance_records SET attendance_status='excused' WHERE service_id='${id(103)}' AND member_id='${id(11)}';`, database, true), /only while a Service is ongoing/);
      assert.equal(sql("SELECT has_function_privilege('anon','public.guard_attendance_finalization()','EXECUTE') OR has_function_privilege('authenticated','public.guard_attendance_finalization()','EXECUTE') OR has_function_privilege('service_role','public.guard_attendance_finalization()','EXECUTE');"), 'f');
    });
  } finally {
    for (const child of workers) { child.stdin.end('ROLLBACK;\n'); child.kill(); }
    sql(`DROP DATABASE ${database} WITH (FORCE);`, 'postgres');
  }
});
