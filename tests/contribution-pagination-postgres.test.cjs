const test = require('node:test'), assert = require('node:assert/strict');
const {spawnSync} = require('node:child_process'), {randomUUID} = require('node:crypto');
const {readFileSync,readdirSync} = require('node:fs');
const {loadTypeScript} = require('./helpers/load-typescript.cjs');
const {filteredModuleSummary} = loadTypeScript('lib/filtered-module-summary.ts');

test('contribution pages preserve complete filtered summaries, historical scope and global sort', {skip:!process.env.UPC_AUTHZ_TEST_PG_PORT}, () => {
 const database='upc_contribution_'+randomUUID().replaceAll('-','');
 function sql(source,db=database,fail=false){const r=spawnSync('psql',['-X','-w','-qAt','-h','127.0.0.1','-p',process.env.UPC_AUTHZ_TEST_PG_PORT,'-U','postgres','-d',db,'-v','ON_ERROR_STOP=1'],{input:source,encoding:'utf8',maxBuffer:8*1024*1024});if(r.error)throw r.error;if(fail){assert.notEqual(r.status,0);return r.stderr;}assert.equal(r.status,0,r.stderr);return r.stdout.trim();}
 const actor=randomUUID(),denied=randomUUID(),role=randomUUID(),a=randomUUID(),b=randomUUID(),member=randomUUID();
 const quote=v=>`'${String(v).replaceAll("'","''")}'`;
 const call=(options={},fail=false)=>{const o={actor,branches:[a],from:'2026-11-01',to:'2026-11-30',search:'',type:'all',payment:'all',sort:'newest',page:1,...options};const result=sql(`SET ROLE service_role; SELECT ${o.standalone ? 'get_standalone_contribution_list_page' : 'get_contribution_list_page'}(${quote(o.actor)},ARRAY[${o.branches.map(quote)}]::uuid[],${[o.from,o.to,o.search,o.type,o.payment,o.sort].map(quote)},${o.page},10);`,database,fail);return fail?result:JSON.parse(result);};
 sql(`CREATE DATABASE ${database};`,'postgres');
 try {
  sql(`DO $$BEGIN IF NOT EXISTS(SELECT 1 FROM pg_roles WHERE rolname='anon') THEN CREATE ROLE anon; END IF; IF NOT EXISTS(SELECT 1 FROM pg_roles WHERE rolname='authenticated') THEN CREATE ROLE authenticated; END IF; IF NOT EXISTS(SELECT 1 FROM pg_roles WHERE rolname='service_role') THEN CREATE ROLE service_role BYPASSRLS; END IF; END$$; CREATE SCHEMA auth; CREATE TABLE auth.users(id uuid PRIMARY KEY,email text,raw_user_meta_data jsonb); CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql AS $$SELECT nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;`);
  for(const file of readdirSync('supabase/migrations').filter(n=>n.endsWith('.sql')).sort())sql(readFileSync('supabase/migrations/'+file,'utf8'));
  sql("INSERT INTO permissions(key,name) VALUES('contributions.view','Contributions') ON CONFLICT(key) DO NOTHING;");
  sql(`INSERT INTO auth.users VALUES('${actor}','reader@example.test','{}'),('${denied}','denied@example.test','{}'); INSERT INTO roles(id,key,name,display_name,is_staff) VALUES('${role}','contribution_reader','Reader','Reader',true); INSERT INTO user_roles(user_id,role_id) VALUES('${actor}','${role}'); INSERT INTO role_permissions SELECT '${role}',id,now() FROM permissions WHERE key='contributions.view'; INSERT INTO church_branches(id,name,code) VALUES('${a}','Receiving','RC'),('${b}','Other home','OH'); INSERT INTO user_branch_access(user_id,church_branch_id) VALUES('${actor}','${a}'); INSERT INTO members(id,first_name,last_name,church_branch_id,is_archived) VALUES('${member}','Zoe','Alvarez','${b}',true);
   INSERT INTO financial_contributions(church_branch_id,contributor_type,visitor_name,member_id,contribution_type,amount,contribution_date,payment_method)
   SELECT '${a}',CASE WHEN n%3=0 THEN 'member' WHEN n%3=1 THEN 'visitor' ELSE 'anonymous' END,CASE WHEN n%3=1 THEN 'Ana Santos' END,CASE WHEN n%3=0 THEN '${member}'::uuid END,CASE WHEN n%2=0 THEN 'tithe' ELSE 'love_offering' END,(n::numeric/100)+0.01,CASE WHEN n>35 THEN '2026-10-15'::date ELSE '2026-11-15'::date END,CASE WHEN n%2=0 THEN 'cash' ELSE 'gcash' END FROM generate_series(1,40)n;
   INSERT INTO financial_contributions(church_branch_id,contributor_type,contribution_type,amount,contribution_date,payment_method) VALUES('${b}','anonymous','other',999.99,'2026-11-15','cash');`);
  const raw=JSON.parse(sql(`SELECT json_agg(json_build_object('contributorType',contributor_type,'contributionDate',contribution_date,'amount',amount::text,'contributionType',contribution_type,'paymentMethod',payment_method,'name',CASE WHEN contributor_type='member' THEN 'Zoe Alvarez' WHEN contributor_type='visitor' THEN visitor_name ELSE 'Anonymous' END)) FROM financial_contributions WHERE church_branch_id='${a}';`));
  for(const options of [{},{search:'santos'},{type:'tithe',payment:'cash'},{search:'alvarez'},{search:'none'},{from:'2000-01-01',to:'2000-01-02'}]){
   const result=call(options),rows=raw.filter(r=>(!options.search||r.name.toLowerCase().includes(options.search))&&(!options.type||r.contributionType===options.type)&&(!options.payment||r.paymentMethod===options.payment));
   const expected=JSON.parse(JSON.stringify(filteredModuleSummary(result.summary,rows)));
   assert.deepEqual(result.summary,expected);
   assert.equal(result.total,expected.totals[0].count);assert(result.records.length<=10);
  }
  const pages=[1,2,3,4].map(page=>call({page,sort:'amount_asc'}));
  assert.equal(new Set(pages.flatMap(p=>p.records.map(r=>r.id))).size,35);
  const amounts=pages.flatMap(p=>p.records.map(r=>Number(r.amount)));
  assert.deepEqual(amounts,[...amounts].sort((x,y)=>x-y));
  assert.equal(call({sort:'contributor_asc'}).records[0].memberLastName,'Alvarez');
  const historical=call({search:'alvarez'}).records[0];assert.equal(historical.memberHomeBranchName,'Other home');assert.equal(historical.branch.name,'Receiving');
  assert.equal(call({page:999}).page,4);
  assert.equal(call({branches:[]}).total,0);
  assert.match(call({branches:[b]},true),/outside your access/);
  assert.match(call({actor:denied},true),/outside your access/);
  assert.match(call({sort:'bad'},true),/Invalid contribution/);
  assert.match(call({from:'2026-12-01'},true),/Invalid contribution/);
  for(const r of ['anon','authenticated'])assert.match(sql(`SET ROLE ${r}; SELECT get_contribution_list_page('${actor}',ARRAY['${a}']::uuid[],'2026-11-01','2026-11-30');`,database,true),/permission denied/);
  sql(`INSERT INTO financial_contributions(church_branch_id,contributor_type,contribution_type,amount,contribution_date,payment_method,deleted_service_name) VALUES
   ('${a}','anonymous','other',100,'2026-11-15','cash','Prior service'),
   ('${a}','anonymous','other',50,'2026-10-15','cash','Prior service');`);
  assert.equal(call().total,36);
  const standalone=call({standalone:true});
  assert.equal(standalone.total,35);
  assert.equal(standalone.summary.comparison.totals[0].count,5);
  assert.match(call({standalone:true,branches:[b]},true),/outside your access/);
  sql(`UPDATE profiles SET archived_at=now() WHERE id='${actor}';`);
  assert.match(call({},true),/outside your access/);
 } finally {sql(`DROP DATABASE ${database} WITH (FORCE);`,'postgres');}
});
