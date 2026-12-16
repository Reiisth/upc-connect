/* eslint-disable @typescript-eslint/no-require-imports -- Isolated PostgreSQL integration test. */
const test=require('node:test'),assert=require('node:assert/strict');
const {spawnSync}=require('node:child_process'),{randomUUID}=require('node:crypto'),{readFileSync,readdirSync}=require('node:fs');
const {loadTypeScript}=require('./helpers/load-typescript.cjs');

test('historical imports validate all five kinds, preserve lifecycle/RBAC, retry safely and roll back whole batches', {skip:!process.env.UPC_AUTHZ_TEST_PG_PORT},()=>{
 const database='upc_import_'+randomUUID().replaceAll('-','');
 function sql(source,db=database,fail=false){
  const r=spawnSync('psql',['-X','-w','-qAt','-h','127.0.0.1','-p',process.env.UPC_AUTHZ_TEST_PG_PORT,'-U','postgres','-d',db,'-v','ON_ERROR_STOP=1'],{input:source,encoding:'utf8',maxBuffer:5*1024*1024});
  if(r.error)throw r.error;if(fail){assert.notEqual(r.status,0,r.stdout);return r.stderr;}
  assert.equal(r.status,0,r.stderr);return r.stdout.trim();
 }
 const id=n=>`00000000-0000-4000-8000-${String(n).padStart(12,'0')}`,actor=id(50),branch=id(1);
 const json=value=>`'${JSON.stringify(value).replaceAll("'","''")}'::jsonb`;
 sql(`CREATE DATABASE ${database};`,'postgres');
 try{
  sql(`DO $$BEGIN IF NOT EXISTS(SELECT 1 FROM pg_roles WHERE rolname='anon') THEN CREATE ROLE anon; END IF; IF NOT EXISTS(SELECT 1 FROM pg_roles WHERE rolname='authenticated') THEN CREATE ROLE authenticated; END IF; IF NOT EXISTS(SELECT 1 FROM pg_roles WHERE rolname='service_role') THEN CREATE ROLE service_role BYPASSRLS; END IF; END$$;
   CREATE SCHEMA auth; CREATE TABLE auth.users(id uuid PRIMARY KEY,email text,raw_user_meta_data jsonb);
   CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql AS $$ SELECT nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$;`);
  for(const file of readdirSync('supabase/migrations').filter(name=>name.endsWith('.sql')).sort())sql(readFileSync('supabase/migrations/'+file,'utf8'));
  const permissions=loadTypeScript('lib/permissions.ts').PERMISSION_KEYS;
  sql(`INSERT INTO auth.users(id,email,raw_user_meta_data) VALUES('${actor}','import@example.test','{}'),('${id(51)}','other@example.test','{}');
   INSERT INTO church_branches(id,name,code) VALUES('${branch}','Import Branch','IMP'),('${id(2)}','Private Branch','PRV');
   INSERT INTO roles(id,key,name,display_name,is_system,is_staff) VALUES('${id(80)}','import_operator','Importer','Importer',false,true);
   INSERT INTO permissions(key,name) SELECT p,p FROM jsonb_array_elements_text(${json(permissions)})p ON CONFLICT(key) DO NOTHING;
   INSERT INTO user_roles(user_id,role_id) VALUES('${actor}','${id(80)}');
   INSERT INTO role_permissions(role_id,permission_id) SELECT '${id(80)}',id FROM permissions WHERE key='administration.import_data';
   INSERT INTO user_branch_access(user_id,church_branch_id) VALUES('${actor}','${branch}');
   INSERT INTO service_types(key,name) VALUES('historical_test','Historical Test');`);
  function stage(kind,rows,{actorId=actor,branchId=branch,source='legacy'}={}){
   return sql(`INSERT INTO historical_import_batches(actor_id,branch_id,kind,source,file_name,file_hash,row_count,payload) VALUES('${actorId}','${branchId}','${kind}','${source}','records.csv',repeat('a',64),${rows.length},${json(rows)}) RETURNING id;`);
  }
  function runImport(batch,preview=true,who=actor){return JSON.parse(sql(`SET ROLE service_role;SELECT process_historical_import('${batch}','${who}',${preview});`));}
  const member=(key,first)=>({row:2,external_id:key,data:{first_name:first,middle_name:null,last_name:'Legacy',registered_on:'2000-01-01',member_status:'active',first_attendance_date:null,department_id:null,position:null,zone:null}});
  const members=stage('members',[member('member-1','Ana'),{...member('member-2','Ben'),row:3}]);
  assert.equal(runImport(members).ready,2);assert.equal(sql('SELECT count(*) FROM members;'),'0');
  assert.equal(runImport(members,false).imported,2);assert.equal(runImport(members,false).alreadyImported,true);
  assert.equal(sql("SELECT count(*) FROM members WHERE (created_at AT TIME ZONE 'Asia/Manila')::date='2000-01-01' AND account_status='no_account';"),'2');
  const retry=stage('members',[member('member-1','Ana')]);assert.equal(runImport(retry).skipped,1);assert.equal(runImport(retry,false).imported,0);
  const changed=stage('members',[member('member-1','Different')]);assert.equal(runImport(changed).errors,1);
  assert.match(sql(`SET ROLE service_role;SELECT process_historical_import('${changed}','${actor}',false);`,database,true),/Fix all errors/);
  const defaultRow={...member('default-date','Default'),data:{...member('default-date','Default').data,registered_on:null}};
  const defaultBatch=stage('members',[defaultRow]);
  const today=sql("SELECT (clock_timestamp() AT TIME ZONE 'Asia/Manila')::date::text;");
  assert.equal(runImport(defaultBatch).rows[0].registeredOn,today);assert.equal(runImport(defaultBatch,false).imported,1);
  assert.equal(sql("SELECT (created_at AT TIME ZONE 'Asia/Manila')::date::text FROM members WHERE first_name='Default';"),today);
  const blankRetry=stage('members',[defaultRow]);const repeated=runImport(blankRetry);assert.equal(repeated.skipped,1);assert.equal(repeated.rows[0].registeredOn,today);
  assert.equal(runImport(blankRetry,false).imported,0);
  assert.equal(sql("SELECT count(*) FROM role_permissions rp JOIN permissions p ON p.id=rp.permission_id WHERE rp.role_id='"+id(80)+"' AND p.key IN ('members.create','services.create','attendance.record','baptisms.water.create','baptisms.holy_ghost.create','contributions.create');"),'0');
  const duplicateNames=stage('members',[member('new-a','Duplicate'),{...member('new-b','Duplicate'),row:3}]);assert.equal(runImport(duplicateNames).errors,1);
  const privateBatch=stage('members',[member('private','Private')],{branchId:id(2)});
  assert.match(sql(`SET ROLE service_role;SELECT process_historical_import('${privateBatch}','${actor}',true);`,database,true),/outside your access/);
  assert.match(sql(`SET ROLE service_role;SELECT process_historical_import('${members}','${id(51)}',false);`,database,true),/unavailable/);
  for(const role of ['anon','authenticated'])assert.match(sql(`SET ROLE ${role};SELECT process_historical_import('${members}','${actor}',false);`,database,true),/permission denied/);
  assert.match(sql('SET ROLE authenticated;SELECT * FROM historical_import_batches;',database,true),/permission denied/);
  const service=(key,name)=>({row:2,external_id:key,data:{name,service_type:'historical_test',service_date:'2000-01-02',start_time:'09:00:00',ended_at:null,status:'completed',notes:null}});
  const services=stage('services',[service('service-1','Old Service')]);assert.equal(runImport(services).ready,1);assert.equal(runImport(services,false).imported,1);
  const memberId=sql("SELECT record_id FROM historical_import_keys WHERE external_id='member-1';"),serviceId=sql("SELECT record_id FROM historical_import_keys WHERE external_id='service-1';");
  const attendanceRow={row:2,external_id:'attendance-1',data:{member_ref:'member-1',service_ref:'service-1',attendance_status:'present',check_in_at:'2000-01-02T01:00:00.000Z',notes:null}};
  const attendance=stage('attendance',[attendanceRow]);assert.equal(runImport(attendance).ready,1);assert.equal(runImport(attendance,false).imported,1);
  assert.equal(sql(`SELECT count(*) FROM attendance_records WHERE service_id='${serviceId}' AND member_id='${memberId}' AND check_in_time='2000-01-02T01:00:00Z' AND recorded_by='${actor}';`),'1');
  assert.match(sql(`SET ROLE service_role;INSERT INTO attendance_records(service_id,member_id,attendance_status,method) SELECT '${serviceId}',id,'present','manual' FROM members WHERE first_name='Ben';`,database,true),/only while a Service is ongoing/);
  const duplicateAttendance=stage('attendance',[{...attendanceRow,external_id:'another-attendance'}]);assert.equal(runImport(duplicateAttendance).errors,1);
  const contributions=[{row:2,external_id:'receipt-1',data:{contributor_type:'anonymous',member_ref:null,visitor_name:null,service_ref:null,contribution_type:'tithe',amount:'1.10',contribution_date:'2000-01-02',payment_method:'cash',notes:null}},
   {row:3,external_id:'receipt-2',data:{contributor_type:'member',member_ref:'member-1',visitor_name:null,service_ref:'service-1',contribution_type:'love_offering',amount:'2.20',contribution_date:'2000-01-02',payment_method:'cash',notes:null}}];
  const giving=stage('contributions',contributions);assert.equal(runImport(giving).ready,2);
  assert.match(sql(`UPDATE services SET status='cancelled' WHERE id='${serviceId}';`,database,true),/cannot be reverted or cancelled/);
  // Completion is now irreversible. Simulate a stale historical link by changing
  // its date after preview instead; commit must still revalidate and roll back.
  sql(`UPDATE services SET service_date=CURRENT_DATE+1 WHERE id='${serviceId}';`);
  assert.match(sql(`SET ROLE service_role;SELECT process_historical_import('${giving}','${actor}',false);`,database,true),/No records were imported/);
  assert.equal(sql('SELECT count(*) FROM financial_contributions;'),'0');assert.equal(sql("SELECT count(*) FROM historical_import_keys WHERE kind='contributions';"),'0');
  assert.equal(sql(`SELECT status FROM historical_import_batches WHERE id='${giving}';`),'ready');
  sql(`UPDATE services SET service_date='2000-01-02' WHERE id='${serviceId}';`);assert.equal(runImport(giving,false).imported,2);assert.equal(sql('SELECT sum(amount)::text FROM financial_contributions;'),'3.30');
  const baptism=(external,ref,type)=>({row:type==='water'?2:3,external_id:external,data:{member_ref:ref,baptism_type:type,baptism_date:null,officiated_by:null,location:null,notes:null}});
  const baptisms=stage('baptisms',[baptism('water-1','member-1','water'),baptism('ghost-1','member-2','holy_ghost')]);assert.equal(runImport(baptisms).ready,2);
  sql("DELETE FROM role_permissions WHERE permission_id=(SELECT id FROM permissions WHERE key='administration.import_data');");
  assert.match(sql(`SET ROLE service_role;SELECT process_historical_import('${baptisms}','${actor}',false);`,database,true),/outside your access/);
  assert.equal(sql('SELECT count(*) FROM baptism_records;'),'0');
  sql(`INSERT INTO role_permissions SELECT '${id(80)}',id FROM permissions WHERE key='administration.import_data';`);assert.equal(runImport(baptisms,false).imported,2);
  assert.equal(sql(`SELECT payload IS NULL FROM historical_import_batches WHERE id='${baptisms}';`),'t');
  assert.equal(sql('SELECT count(*) FROM member_migrations;'),'0','Importing members must not invent transfers');
  const expired=stage('members',[member('expired','Expired')]);sql(`UPDATE historical_import_batches SET created_at=now()-interval '2 hours' WHERE id='${expired}';`);
  assert.match(sql(`SET ROLE service_role;SELECT process_historical_import('${expired}','${actor}',true);`,database,true),/expired/);
 }finally{sql(`DROP DATABASE ${database} WITH (FORCE);`,'postgres');}
});
