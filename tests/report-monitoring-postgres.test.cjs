const test=require('node:test'),assert=require('node:assert/strict');
const {spawnSync}=require('node:child_process'),{randomUUID}=require('node:crypto'),{readFileSync,readdirSync}=require('node:fs');
const {calculateWeeklyInactivity,manilaDateFromTimestamp}=require('../lib/inactivity/calculate.ts');
const {summarizeInactivity}=require('./helpers/load-typescript.cjs').loadTypeScript('lib/analytics/assemble.ts');
test('database monitoring matches the existing calculator for edge cases and four years of attendance', {skip:!process.env.UPC_AUTHZ_TEST_PG_PORT},async()=>{
 const database='upc_monitor_'+randomUUID().replaceAll('-','');
 function sql(source,db=database,fail=false){const r=spawnSync('psql',['-X','-w','-qAt','-h','127.0.0.1','-p',process.env.UPC_AUTHZ_TEST_PG_PORT,'-U','postgres','-d',db,'-v','ON_ERROR_STOP=1'],{input:source,encoding:'utf8',maxBuffer:8*1024*1024});if(r.error)throw r.error;if(fail){assert.notEqual(r.status,0);return r.stderr;}assert.equal(r.status,0,r.stderr);return r.stdout.trim();}
 const {generatePresentation}=await import('../scripts/presentation-data.mjs'),{insert,literal}=await import('../scripts/hosted-demo-env.mjs');
 const actor=randomUUID(),other=randomUUID(),role=randomUUID();
 sql(`CREATE DATABASE ${database};`,'postgres');
 try{
  sql(`DO $$BEGIN IF NOT EXISTS(SELECT 1 FROM pg_roles WHERE rolname='anon') THEN CREATE ROLE anon; END IF; IF NOT EXISTS(SELECT 1 FROM pg_roles WHERE rolname='authenticated') THEN CREATE ROLE authenticated; END IF; IF NOT EXISTS(SELECT 1 FROM pg_roles WHERE rolname='service_role') THEN CREATE ROLE service_role BYPASSRLS; END IF; END$$; CREATE SCHEMA auth; CREATE TABLE auth.users(id uuid PRIMARY KEY,email text,raw_user_meta_data jsonb); CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql AS $$SELECT nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;`);
  const countsMigration='20261130110000_completed_service_counts.sql';
  for(const file of readdirSync('supabase/migrations').filter(n=>n.endsWith('.sql')&&n!==countsMigration).sort())sql(readFileSync('supabase/migrations/'+file,'utf8'));
  const d=generatePresentation('2026-11-28',[{id:randomUUID(),name:'Faith Kid'}]);
  const members=d.members.map(m=>({id:m.id,first_name:m.first_name,last_name:m.last_name,church_branch_id:m.church_branch_id,created_at:m.created_at,member_status:m.member_status,is_archived:m.is_archived}));
  // Null/future/partial-week registrations and home/foreign excuse rules.
  members[0].created_at=null;members[1].created_at='2027-01-01T00:00:00+08:00';members[2].created_at='2026-11-17T00:00:00+08:00';members[3].created_at='2026-11-16T00:00:00+08:00';members[4].is_archived=true;
  const neverAttended=randomUUID();members.push({id:neverAttended,first_name:'Long',last_name:'Absence',church_branch_id:d.branches[0].id,created_at:'2020-01-01T00:00:00+08:00',member_status:'inactive',is_archived:false});
  sql(`INSERT INTO auth.users VALUES('${actor}','reader@example.test','{}'),('${other}','denied@example.test','{}'); INSERT INTO roles(id,key,name,display_name,is_staff) VALUES('${role}','report_reader','Reader','Reader',true); INSERT INTO permissions(key,name) VALUES('reports.view','Reports') ON CONFLICT(key) DO NOTHING; INSERT INTO user_roles(user_id,role_id) VALUES('${actor}','${role}'); INSERT INTO role_permissions SELECT '${role}',id,now() FROM permissions WHERE key='reports.view';`+insert('church_branches',d.branches)+insert('service_types',d.serviceTypes)+insert('user_branch_access',d.branches.map(b=>({user_id:actor,church_branch_id:b.id})))+insert('members',members)+insert('services',d.services));
  for(let offset=0;offset<d.attendance.length;offset+=10000)sql(insert('attendance_records',d.attendance.slice(offset,offset+10000)));
  sql(readFileSync('supabase/migrations/'+countsMigration,'utf8'));
  sql('ANALYZE attendance_records; ANALYZE services; ANALYZE members;');
  const array=ids=>`ARRAY[${ids.map(literal).join(',')}]::uuid[]`;
  const branchId=d.branches[0].id;
  const invocation=`SELECT get_branch_member_inactivity('${actor}','${branchId}','${d.anchor}');`;
  assert.match(sql('SET ROLE service_role; '+invocation,database,true),/outside your access/i);
  sql(`INSERT INTO permissions(key,name) VALUES('inactivity.view','Inactivity') ON CONFLICT(key) DO NOTHING; INSERT INTO role_permissions(role_id,permission_id) SELECT '${role}',id FROM permissions WHERE key='inactivity.view' ON CONFLICT DO NOTHING;`);
  for(const browserRole of ['anon','authenticated']){
   assert.match(sql('SET ROLE '+browserRole+'; '+invocation,database,true),/permission denied/);
  }
  assert.match(sql(`SET ROLE service_role; SELECT compute_member_monitoring(${array([branchId])},'${d.anchor}');`,database,true),/permission denied/);
  const branchStarted=performance.now();
  const branchResult=JSON.parse(sql('SET ROLE service_role; '+invocation));
  const branchMilliseconds=Math.round(performance.now()-branchStarted);
  const reference=JSON.parse(sql(`SET ROLE service_role; SELECT get_report_monitoring('${actor}',${array([branchId])},'${d.anchor}');`));
  assert.deepEqual(branchResult.map(({memberName,memberLastName,memberStatus,...summary})=>{
   const member=members.find(m=>m.id===summary.memberId);
   assert.equal(memberName,member.first_name+' '+member.last_name);
   assert.equal(memberLastName,member.last_name);
   assert.equal(memberStatus,member.member_status);
   return summary;
  }),reference);
  const [rawRows,rawBytes]=sql(`SELECT count(*)||','||coalesce(sum(octet_length(to_jsonb(a)::text)),0)
    FROM (SELECT a.id,a.member_id,a.service_id,a.attendance_status,
      jsonb_build_object('church_branch_id',s.church_branch_id,'status',s.status,'service_date',s.service_date) services
      FROM attendance_records a JOIN members m ON m.id=a.member_id JOIN services s ON s.id=a.service_id
      WHERE m.church_branch_id='${branchId}' AND NOT m.is_archived AND s.status='completed'
        AND s.service_date BETWEEN '2020-01-01' AND '${d.anchor}' AND a.attendance_status IN ('present','excused')) a;`).split(',').map(Number);
  console.log(JSON.stringify({branchMilliseconds,rawRows,rawBytes,summaryRows:branchResult.length,summaryBytes:Buffer.byteLength(JSON.stringify(branchResult))}));
  for(const branches of [d.branches,[d.branches[0]]]){
   const ids=branches.map(b=>b.id),expected=calculateWeeklyInactivity({members:members.filter(m=>!m.is_archived&&ids.includes(m.church_branch_id)).map(m=>({id:m.id,branchId:m.church_branch_id,registrationDate:manilaDateFromTimestamp(m.created_at)})),services:d.services.map(s=>({id:s.id,branchId:s.church_branch_id,serviceDate:s.service_date,status:s.status})),attendance:d.attendance.map(a=>({memberId:a.member_id,serviceId:a.service_id,status:a.attendance_status})),thresholds:new Map(branches.map(b=>[b.id,b.inactivity_threshold_weeks])),today:d.anchor}).sort((a,b)=>a.memberId.localeCompare(b.memberId));
   const started=performance.now(),actual=JSON.parse(sql(`SET ROLE service_role; SELECT get_report_monitoring('${actor}',${array(ids)},'${d.anchor}');`));
   assert.equal(actual.length,expected.length);
   assert(actual.find(m=>m.memberId===neverAttended).consecutiveAbsentWeeks>8,'Absence history must never be truncated to the recent-rate window');
   for(let i=0;i<actual.length;i++){if(expected[i].recentAttendanceRate!==null){assert(Math.abs(actual[i].recentAttendanceRate-expected[i].recentAttendanceRate)<1e-10);actual[i].recentAttendanceRate=expected[i].recentAttendanceRate;}assert.deepEqual(actual[i],expected[i]);}
   const oldMilliseconds=Math.round(performance.now()-started),totalsStarted=performance.now();
   const totals=JSON.parse(sql(`SET ROLE service_role; SELECT get_report_monitoring_totals('${actor}',${array(ids)},'${d.anchor}');`));
   const totalsBytes=Buffer.byteLength(JSON.stringify(totals));
   for(const group of [null,...ids]){
    const reference=JSON.parse(JSON.stringify(summarizeInactivity(group===null?expected:expected.filter(m=>m.branchId===group))));
    const result=totals.find(t=>t.branchId===group);assert(result);delete result.branchId;
    for(const field of ['needsFollowUpPercent','averageConsecutiveAbsentWeeks'])if(reference[field]!==null){assert(Math.abs(result[field]-reference[field])<1e-10);result[field]=reference[field];}
    assert.deepEqual(result,reference);
   }
   console.log(JSON.stringify({members:actual.length,attendance:d.attendance.length,oldMilliseconds,totalsMilliseconds:Math.round(performance.now()-totalsStarted),oldBytes:Buffer.byteLength(JSON.stringify(actual)),totalsBytes}));
  }
  for(const r of ['anon','authenticated'])assert.match(sql(`SET ROLE ${r}; SELECT get_report_monitoring('${actor}',${array(d.branches.map(b=>b.id))},'${d.anchor}');`,database,true),/permission denied/);
  for(const r of ['anon','authenticated'])assert.match(sql(`SET ROLE ${r}; SELECT get_report_monitoring_totals('${actor}',${array(d.branches.map(b=>b.id))},'${d.anchor}');`,database,true),/permission denied/);
  const signal = flag => `SELECT reconcile_member_follow_up_signals('[{"memberId":"${neverAttended}","branchId":"${branchId}","needsFollowUp":${flag}}]');`;
  const caseState = () => sql(`SELECT count(*) || ':' || coalesce(max(next_due_date)::text, 'none') FROM member_follow_up_cases WHERE member_id='${neverAttended}' AND closed_at IS NULL;`);
  const attempt = (date, action, next = 'NULL') => `INSERT INTO member_follow_ups (member_id,church_branch_id,follow_up_date,method,outcome,case_action,next_follow_up_date)
    VALUES ('${neverAttended}','${branchId}','${date}','call','contacted','${action}',${next});`;
  sql(signal(true) + signal(true));
  assert.equal(caseState(), '1:none');
  sql(attempt('2026-11-20', 'schedule', "'2026-11-27'"));
  assert.equal(caseState(), '1:2026-11-27');
  sql(attempt('2026-11-19', 'resolve'));
  assert.equal(caseState(), '1:2026-11-27', 'A backdated entry must preserve the current task');
  sql(attempt('2026-11-26', 'resolve') + signal(true));
  assert.equal(caseState(), '0:none', 'A continuous flag must not recreate a resolved case');
  assert.equal(sql(`SELECT count(*) FROM member_follow_ups WHERE member_id='${neverAttended}' AND case_id IS NOT NULL;`), '3');
  sql(signal(false) + signal(true));
  assert.equal(caseState(), '1:none', 'A new flag opens a new case');
  assert.match(sql(`SET ROLE service_role; ${signal(true)}`,database,true), /permission denied/);
  sql(`UPDATE church_branches SET is_active=false WHERE id='${d.branches[1].id}';`);
  assert.deepEqual(JSON.parse(sql(`SET ROLE service_role; SELECT get_report_monitoring('${actor}',${array([d.branches[1].id])},'${d.anchor}');`)),[]);
  assert.match(sql(`SET ROLE service_role; SELECT get_report_monitoring('${other}',${array([d.branches[0].id])},'${d.anchor}');`,database,true),/outside your access/);
  assert.match(sql(`SET ROLE service_role; SELECT get_report_monitoring_totals('${other}',${array([d.branches[0].id])},'${d.anchor}');`,database,true),/outside your access/);
  sql(`DELETE FROM user_branch_access WHERE user_id='${actor}' AND church_branch_id='${d.branches[1].id}';`);
  assert.match(sql(`SET ROLE service_role; SELECT get_report_monitoring('${actor}',${array(d.branches.map(b=>b.id))},'${d.anchor}');`,database,true),/outside your access/);
  sql(`UPDATE profiles SET archived_at=now() WHERE id='${actor}';`);
  assert.match(sql(`SET ROLE service_role; SELECT get_report_monitoring('${actor}',${array([d.branches[0].id])},'${d.anchor}');`,database,true),/outside your access/);
 }finally{sql(`DROP DATABASE ${database} WITH (FORCE);`,'postgres');}
});
