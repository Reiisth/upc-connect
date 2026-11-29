const test=require('node:test'),assert=require('node:assert/strict');
const {spawnSync}=require('node:child_process'),{randomUUID}=require('node:crypto'),{readFileSync,readdirSync}=require('node:fs');
test('system activity captures committed changes, closes write grants and preserves sample provenance',{skip:!process.env.UPC_AUTHZ_TEST_PG_PORT},()=>{
 const database='upc_activity_'+randomUUID().replaceAll('-',''),admin=randomUUID(),staff=randomUUID(),a=randomUUID(),b=randomUUID(),ar=randomUUID(),sr=randomUUID(),member=randomUUID();
 function sql(source,db=database,fail=false){const r=spawnSync('psql',['-X','-w','-qAt','-h','127.0.0.1','-p',process.env.UPC_AUTHZ_TEST_PG_PORT,'-U','postgres','-d',db,'-v','ON_ERROR_STOP=1'],{input:source,encoding:'utf8',maxBuffer:5*1024*1024});if(r.error)throw r.error;if(fail){assert.notEqual(r.status,0);return r.stderr;}assert.equal(r.status,0,r.stderr);return r.stdout.trim();}
 const arr=ids=>`ARRAY[${ids.map(id=>`'${id}'`).join(',')}]::uuid[]`;
 const events=(actor=admin,ids=[a,b],global=actor===admin,source='all',page=1,sort='newest')=>JSON.parse(sql(`SET ROLE service_role;SELECT get_system_activity_page('${actor}',${arr(ids)},${global},'2026-01-01','2099-12-31','','${source}','all',${page},'${sort}');`));
 sql(`CREATE DATABASE ${database};`,'postgres');try{
  sql(`DO $$BEGIN IF NOT EXISTS(SELECT 1 FROM pg_roles WHERE rolname='anon') THEN CREATE ROLE anon;END IF;IF NOT EXISTS(SELECT 1 FROM pg_roles WHERE rolname='authenticated') THEN CREATE ROLE authenticated;END IF;IF NOT EXISTS(SELECT 1 FROM pg_roles WHERE rolname='service_role') THEN CREATE ROLE service_role BYPASSRLS;END IF;END$$;CREATE SCHEMA auth;CREATE TABLE auth.users(id uuid PRIMARY KEY,email text,raw_user_meta_data jsonb);CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql AS $$SELECT nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;`);
  for(const file of readdirSync('supabase/migrations').filter(n=>n.endsWith('.sql')).sort())sql(readFileSync('supabase/migrations/'+file,'utf8'));
  sql("INSERT INTO permissions(key,name) VALUES('members.view','Members') ON CONFLICT(key) DO NOTHING;");
  sql(`INSERT INTO auth.users VALUES('${admin}','admin@example.test','{"display_name":"Administrator"}'),('${staff}','staff@example.test','{"display_name":"Branch staff"}');INSERT INTO roles(id,key,name,display_name,is_staff) VALUES('${ar}','system_admin','Admin','Admin',true),('${sr}','activity_reader','Reader','Reader',true);INSERT INTO user_roles(user_id,role_id) VALUES('${admin}','${ar}'),('${staff}','${sr}');INSERT INTO role_permissions(role_id,permission_id) SELECT '${ar}',id FROM permissions;INSERT INTO role_permissions(role_id,permission_id) SELECT '${sr}',id FROM permissions WHERE key='administration.logs.view';INSERT INTO church_branches(id,name) VALUES('${a}','Alpha'),('${b}','Beta');INSERT INTO user_branch_access(user_id,church_branch_id) VALUES('${staff}','${a}');`);
  assert.equal(events().total,0,'Owner fixture setup is not an app-user event');
  sql(`SET ROLE service_role;SELECT set_config('request.headers','{"x-upc-actor":"${admin}"}',false);INSERT INTO members(id,first_name,last_name,church_branch_id) VALUES('${member}','Member','Private','${a}');UPDATE members SET phone_number='private-value' WHERE id='${member}';`);
  let data=events();assert.equal(data.total,2);assert(data.rows.every(row=>row.actor_id===admin&&row.branch_id===a&&row.source==='database'));assert(!JSON.stringify(data).includes('private-value'));assert(data.rows.some(r=>r.details.changedFields.includes('phone_number')));
  assert.equal(events(staff,[a],false).total,2);
  assert.match(sql(`SET ROLE service_role;SELECT get_system_activity_page('${staff}',${arr([b])},false,'2026-01-01','2099-12-31');`,database,true),/outside your access/);
  assert.match(sql(`SET ROLE service_role;SELECT get_system_activity_page('${staff}',${arr([a])},true,'2026-01-01','2099-12-31');`,database,true),/outside your access/);
  sql(`BEGIN;SET LOCAL ROLE service_role;SELECT set_config('request.headers','{"x-upc-actor":"${admin}"}',true);UPDATE members SET zone=2 WHERE id='${member}';ROLLBACK;`);assert.equal(events().total,2);
  sql(`SET ROLE service_role;SELECT append_system_activity('${admin}',${arr([a,b])},'page.opened','members','{}');`);assert.equal(events().total,4);assert.equal(events(staff,[a],false).total,3);
  assert.match(sql(`SET ROLE service_role;SELECT append_system_activity('${staff}',${arr([a])},'page.opened','members','{}');`,database,true),/outside your access/);
  assert.match(sql(`SET ROLE service_role;SELECT append_system_activity('${admin}',${arr([a])},'page.opened','members','{"password":"never"}');`,database,true),/Invalid activity/);
  sql(`INSERT INTO system_activity(actor_id,branch_id,action,resource,source,occurred_at,sample_key) VALUES('${staff}','${a}','page.opened','members','sample','2026-11-09T09:00:00+08:00','sample-one');`);
  const sample=events(admin,[a,b],true,'sample');assert.equal(sample.total,1);assert.equal(sample.rows[0].source,'sample');assert(Date.parse(sample.rows[0].recorded_at)>Date.parse(sample.rows[0].occurred_at));
  for(const role of ['anon','authenticated']){
   assert.match(sql(`SET ROLE ${role};SELECT * FROM system_activity;`,database,true),/permission denied/);
   assert.match(sql(`SET ROLE ${role};SELECT append_system_activity('${admin}',${arr([a])},'page.opened','members');`,database,true),/permission denied/);
   assert.match(sql(`SET ROLE ${role};SELECT get_system_activity_page('${admin}',${arr([a])},false,'2026-01-01','2099-12-31');`,database,true),/permission denied/);
  }
  for(const operation of ["DELETE FROM system_activity", "UPDATE system_activity SET source='application'", "INSERT INTO system_activity(action,resource,source) VALUES('x','x','application')"])assert.match(sql(`SET ROLE service_role;${operation};`,database,true),/permission denied/);
  sql(`UPDATE profiles SET archived_at=now() WHERE id='${staff}';`);
  assert.match(sql(`SET ROLE service_role;SELECT get_system_activity_page('${staff}',${arr([a])},false,'2026-01-01','2099-12-31');`,database,true),/outside your access/);
 }finally{sql(`DROP DATABASE ${database} WITH(FORCE);`,'postgres');}
});
