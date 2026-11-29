import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { createClient } from '@supabase/supabase-js';
import { context,query,snapshot,authUsers,privateWrite,ROOT,literal } from './hosted-demo-env.mjs';
import { validatePresentation } from './presentation-data.mjs';
const read=p=>JSON.parse(readFileSync(p,'utf8'));
const log=console.log;console.log=()=>{};const ctx=context([]);console.log=log;
const prepared=read(resolve(ROOT,'supabase/.temp/presentation-reset/prepared.json'));ctx.dir=prepared.dir;
const d=read(resolve(ctx.dir,'dataset.json')),expected=validatePresentation(d),receipt=read(resolve(ctx.dir,'reset-receipt.json'));
assert(['activated','verified'].includes(receipt.phase));
const actual=snapshot(ctx,'final-verification'),before=read(resolve(ctx.dir,'before.json'));
assert.equal(actual.security,before.security);assert.equal(actual.migrations,before.migrations);
for(const t of ['roles','permissions','role_permissions','departments','member_field_definitions'])assert.equal(actual.references[t],before.references[t]);
for(const [t,n]of Object.entries({members:d.members.length,services:d.services.length,attendance_records:d.attendance.length,financial_contributions:d.contributions.length,baptism_records:d.baptisms.length,member_follow_ups:d.followUps.length,profiles:6,account_members:6,user_roles:12,user_branch_access:12,church_branches:2,service_types:3}))assert.equal(actual.counts[t],n,t);
const stats=query(ctx,`SELECT s.id,s.service_date::text date,s.service_type type,s.church_branch_id branch,
 (SELECT count(*)::int FROM public.attendance_records a WHERE a.service_id=s.id AND a.attendance_status='present') attendees,
 (SELECT sum(c.amount)::int FROM public.financial_contributions c WHERE c.service_id=s.id) collection,
 (SELECT count(*)::int FROM public.attendance_records a WHERE a.service_id=s.id) eligible,
 (SELECT count(*)::int FROM public.financial_contributions c WHERE c.service_id=s.id) donors
 FROM public.services s WHERE s.status='completed' ORDER BY s.id;`,'verified-service-statistics');
assert.deepEqual(stats,d.serviceStats.slice().sort((a,b)=>a.id.localeCompare(b.id)),'Service attendance/collections differ from validated dataset');
const parentPairs=Object.entries(d.parents).flatMap(([child,parents])=>parents.map(parent=>`(${literal(child)}::uuid,${literal(parent)}::uuid)`)).join(',');
const checks=query(ctx,`WITH parent_links(child,parent) AS (VALUES ${parentPairs}) SELECT
 (SELECT count(*)::int FROM public.baptism_records WHERE baptism_type='water') water,
 (SELECT count(*)::int FROM public.members WHERE middle_name IS NULL) without_middle_name,
 (SELECT count(*)::int FROM public.attendance_records a JOIN public.services s ON s.id=a.service_id JOIN public.members m ON m.id=a.member_id WHERE a.attendance_status='present' AND age(s.service_date,m.birth_date)<interval '18 years' AND NOT EXISTS(SELECT 1 FROM parent_links p JOIN public.attendance_records pa ON pa.member_id=p.parent AND pa.service_id=s.id AND pa.attendance_status='present' WHERE p.child=m.id)) unaccompanied_children,
 (SELECT count(*)::int FROM public.financial_contributions WHERE member_id IN (${d.poverty.map(literal).join(',')})) poverty_gifts,
 (SELECT count(*)::int FROM public.financial_contributions c JOIN public.members m ON m.id=c.member_id WHERE age(c.contribution_date,m.birth_date)<interval '18 years') child_gifts,
 (SELECT count(*)::int FROM public.financial_contributions c WHERE NOT EXISTS(SELECT 1 FROM public.attendance_records a WHERE a.service_id=c.service_id AND a.member_id=c.member_id AND a.attendance_status='present')) absent_donors,
 (SELECT count(*)::int FROM public.attendance_records a JOIN public.members m ON m.id=a.member_id JOIN public.services s ON s.id=a.service_id WHERE s.status<>'completed' OR s.service_date<(m.created_at AT TIME ZONE 'Asia/Manila')::date OR s.service_date>${literal(d.anchor)}::date) invalid_attendance,
 (SELECT count(*)::int FROM public.baptism_records b JOIN public.members m ON m.id=b.member_id WHERE b.baptism_date<(m.created_at AT TIME ZONE 'Asia/Manila')::date OR b.baptism_date>${literal(d.anchor)}::date OR b.baptism_type='water' AND age(b.baptism_date,m.birth_date)<interval '8 years') invalid_baptisms,
 (SELECT count(*)::int FROM generate_series('2023-01-01'::date,${literal(d.anchor)}::date,interval '1 day') date CROSS JOIN public.church_branches b WHERE extract(dow FROM date) IN (0,5) AND NOT EXISTS(SELECT 1 FROM public.services s WHERE s.service_date=date::date AND s.church_branch_id=b.id AND s.status='completed' AND s.service_type=CASE WHEN extract(dow FROM date)=0 THEN 'sunday_morning' ELSE 'prayer_meeting' END)) missing_weekly_services,
 (SELECT count(*)::int FROM public.services WHERE service_type='sunday_morning' AND start_time>='12:00:00') sunday_afternoons,
 (SELECT count(*)::int FROM public.services WHERE service_type='candlelight_service' AND status='completed') completed_candlelight_services,
 (SELECT count(*)::int FROM public.historical_import_batches)+(SELECT count(*)::int FROM public.historical_import_keys)+(SELECT count(*)::int FROM public.ai_report_documents) old_imports_or_reports,
 (SELECT count(*)::int FROM public.member_migrations) migration_records,
 (SELECT count(*)::int FROM public.profiles WHERE archived_at IS NOT NULL) inactive_staff_accounts;`,'integrity-checks')[0];
assert.equal(checks.water,705);assert.equal(checks.without_middle_name,expected.without_middle_name);assert.equal(checks.completed_candlelight_services,6);assert.equal(checks.migration_records,44);
for(const key of ['unaccompanied_children','poverty_gifts','child_gifts','absent_donors','invalid_attendance','invalid_baptisms','missing_weekly_services','sunday_afternoons','old_imports_or_reports','inactive_staff_accounts'])assert.equal(checks[key],0,key);
const status=query(ctx,`SELECT b.id,coalesce(sum(s.active_delta),0)::int active,coalesce(sum(s.inactive_delta),0)::int inactive,(SELECT count(*)::int FROM public.members m WHERE m.church_branch_id=b.id AND m.member_status='active') expected_active,(SELECT count(*)::int FROM public.members m WHERE m.church_branch_id=b.id AND m.member_status='inactive') expected_inactive FROM public.church_branches b LEFT JOIN public.member_status_counts s ON s.branch_id=b.id GROUP BY b.id ORDER BY b.id;`,'status-counts');
for(const b of status){assert.equal(b.active,b.expected_active);assert.equal(b.inactive,b.expected_inactive);}
const tables=read(resolve(ctx.dir,'inventory.json')).map(t=>t.tablename);
const forbidden=query(ctx,tables.map(t=>`SELECT '${t}' tablename,count(*)::int n FROM public.${t} r WHERE row_to_json(r)::text ~* '(^|[^a-z])demo([^a-z]|$)'`).join(' UNION ALL '),'forbidden-word-check');
for(const t of forbidden)assert.equal(t.n,0,`Unwanted placeholder text in ${t.tablename}`);
const users=await authUsers(ctx.client);assert.equal(users.length,6);assert(!users.some(u=>receipt.oldAccountIds.includes(u.id)));
const permissions=query(ctx,`SELECT r.key role,p.key permission FROM public.roles r JOIN public.role_permissions rp ON rp.role_id=r.id JOIN public.permissions p ON p.id=rp.permission_id WHERE r.is_active AND p.is_active;`,'role-permissions');
const accountResults=[];assert(ctx.publicKey,'Public key needed for real login verification');
for(const a of receipt.accounts) {
  const browser=createClient(ctx.url,ctx.publicKey,{auth:{persistSession:false,autoRefreshToken:false}});
  const login=await browser.auth.signInWithPassword({email:a.email,password:a.password});assert.ifError(login.error);assert.equal(login.data.user.id,a.id);
  const owned=await browser.from('account_members').select('member_id').eq('user_id',a.id);assert.ifError(owned.error);assert(owned.data.some(m=>m.member_id===d.staff[a.key]));
  for(const permission of ['members.view','reports.view','contributions.view','administration.import_data','profile.update']) {
    const check=await browser.rpc('has_permission',{permission_key:permission});assert.ifError(check.error);assert.equal(check.data,permissions.some(p=>(p.role===a.role||p.role==='member')&&p.permission===permission),`${a.key}/${permission}`);
  }
  for(const b of d.branches){const check=await browser.rpc('has_branch_access',{branch_id:b.id});assert.ifError(check.error);assert.equal(check.data,true);}
  const privileged=await browser.rpc('get_reports_analytics',{p_branch_ids:d.branches.map(b=>b.id),p_from:d.start,p_to:d.anchor,p_grouping:'month',p_as_of:d.anchor});assert.equal(privileged.error?.code,'42501');
  await browser.auth.signOut({scope:'local'});accountResults.push({name:a.name,email:a.email,role:a.role,login:true,linked_member:d.staff[a.key],permissions_verified:true});console.log(`Verified login and linked profile: ${a.name}`);
}
const analytics=await ctx.client.rpc('get_reports_analytics',{p_branch_ids:d.branches.map(b=>b.id),p_from:d.start,p_to:d.anchor,p_grouping:'month',p_as_of:d.anchor});assert.ifError(analytics.error);
assert.equal(analytics.data.membership.find(r=>r.branchId===null).nonArchivedMembers,d.members.length);
const actualTotal=Number(analytics.data.contributions.find(r=>r.branchId===null).totalAmount);assert.equal(actualTotal,d.contributions.reduce((n,c)=>n+c.amount,0));
const admin=receipt.accounts.find(a=>a.key==='admin');
const history=await ctx.client.rpc('get_member_status_history',{p_actor_id:admin.id,p_branch_ids:d.branches.map(b=>b.id),p_from:d.start,p_to:d.anchor,p_grouping:'month'});assert.ifError(history.error);
const closing=history.data.points.at(-1);assert.equal(Number(closing.active),696);assert.equal(Number(closing.inactive),54);
const movement=await ctx.client.rpc('get_member_migration_analytics',{p_actor_id:admin.id,p_branch_ids:d.branches.map(b=>b.id),p_from:d.start,p_to:d.anchor,p_grouping:'month'});assert.ifError(movement.error);
receipt.phase='verified';receipt.verifiedAt=new Date().toISOString();privateWrite(resolve(ctx.dir,'reset-receipt.json'),receipt);
const results={project:prepared.project,verifiedAt:receipt.verifiedAt,...expected,accounts:accountResults,old_accounts_removed:receipt.deletedAccounts.length,integrity:checks,status,analytics_verified:true,schema_and_permissions_preserved:true};
privateWrite(resolve(ctx.dir,'verification-results.json'),results);console.log(JSON.stringify(results,null,2));
privateWrite(resolve(ctx.dir,'login-credentials.txt'),[
  'UPC Connect',
  'Sign in: https://upc-connect.vercel.app/login',
  'All six staff accounts have access to Batangas City and Bauan.',
  ...receipt.accounts.map(a=>`\n${a.name}\nRole: ${a.role}\nEmail: ${a.email}\nPassword: ${a.password}`),
  '',
].join('\n'));
