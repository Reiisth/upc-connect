import assert from 'node:assert/strict';
import { readFileSync,existsSync } from 'node:fs';
import { resolve,relative } from 'node:path';
import { randomBytes } from 'node:crypto';
import { context,query,snapshot,authUsers,privateWrite,ROOT,PROJECT,literal,insert,hash } from './hosted-demo-env.mjs';
import { ACCOUNTS,validatePresentation } from './presentation-data.mjs';
const read=path=>JSON.parse(readFileSync(path,'utf8'));
const log=console.log;console.log=()=>{};const ctx=context();console.log=log;
assert(ctx.execute,'Use --execute with the exact project confirmation.');
const prepared=read(resolve(ROOT,'supabase/.temp/presentation-reset/prepared.json'));
assert.equal(prepared.project,PROJECT);assert(Date.now()-Date.parse(prepared.preparedAt)<12*3600000,'Preparation is stale.');
ctx.dir=prepared.dir;
const data=read(resolve(ctx.dir,'dataset.json')),expected=validatePresentation(data),before=read(resolve(ctx.dir,'before.json'));
const manifest=read(resolve(ctx.dir,'backup-manifest.json'));
for(const file of Object.values(manifest.files))assert.equal(hash(readFileSync(resolve(ROOT,file.file),'utf8')),file.sha256,'Backup checksum mismatch.');
const receiptPath=resolve(ctx.dir,'reset-receipt.json');
const receipt=existsSync(receiptPath)?read(receiptPath):{phase:'prepared',deletedAccounts:[],accounts:[],chunks:[]};
const save=()=>privateWrite(receiptPath,receipt);
const tables=read(resolve(ctx.dir,'inventory.json')).map(t=>t.tablename);
const config=['roles','permissions','role_permissions','departments','member_field_definitions'];
const expectedTables=[...config,'account_members','ai_report_documents','attendance_records','baptism_records','church_branches','financial_contributions','historical_import_batches','historical_import_keys','member_custom_field_values','member_follow_ups','member_migration_tracking','member_migrations','member_status_counts','member_status_tracking','members','profiles','service_types','services','user_branch_access','user_roles'];
assert.deepEqual([...tables].sort(),expectedTables.sort(),'Unknown production tables require explicit reset handling.');
const roles=query(ctx,'SELECT id,key FROM public.roles WHERE is_active;','reset-roles');
for(const a of ACCOUNTS)assert(roles.some(r=>r.key===a.role));assert(roles.some(r=>r.key==='member'));
const safeRead=(sql,label)=>{for(let attempt=1;attempt<=3;attempt++){try{return query(ctx,sql,`${label}-${attempt}`);}catch(e){if(attempt===3)throw e;}}};
function transact(sql,label,committed) {
  try{query(ctx,`BEGIN; ${sql} COMMIT; SELECT 'complete' result;`,label,true);}
  catch(error){if(!committed())throw error;console.log(`Verified committed transaction after a lost response: ${label}`);}
}
function assertCorePreserved(after) {
  assert.equal(after.security,before.security,'Security/schema changed');assert.equal(after.migrations,before.migrations,'Migration ledger changed');
  for(const t of config)assert.equal(after.references[t],before.references[t],`${t} configuration changed`);
}
if(receipt.phase==='prepared') {
  const fresh=snapshot(ctx,'immediately-before-reset');assertCorePreserved(fresh);
  assert.deepEqual(fresh.counts,before.counts,'Data changed since backup');
  const fingerprintPath=resolve(ctx.dir,'before-fingerprints.json');
  assert(existsSync(fingerprintPath),'Preparation must include full-table fingerprints.');
  const freshFingerprints=safeRead(tables.map(t=>`SELECT '${t}' tablename,count(*)::int count,md5(coalesce(string_agg(row_to_json(r)::text,'' ORDER BY row_to_json(r)::text),'')) fingerprint FROM public.${t} r`).join(' UNION ALL '),'fresh-fingerprints');
  assert.deepEqual(freshFingerprints,read(fingerprintPath),'Production changed after backup');
  const users=await authUsers(ctx.client),oldUsers=read(resolve(ctx.dir,'previous-auth-users.json'));
  assert.deepEqual(users.map(u=>[u.id,u.updated_at]).sort(),oldUsers.map(u=>[u.id,u.updated_at]).sort(),'Accounts changed after backup');
  const [{n:objects}]=safeRead('SELECT count(*)::int n FROM storage.objects;','storage-check');assert.equal(objects,0,'Storage objects require backup and explicit removal.');
  const deletions=['historical_import_keys','historical_import_batches','ai_report_documents','attendance_records','financial_contributions','baptism_records','member_follow_ups','member_custom_field_values','account_members','member_migrations','members','services','user_branch_access','user_roles','member_status_counts','church_branches','service_types'];
  console.log('Backup verified. Replacing all operational data and all existing accounts.');
  transact(`LOCK TABLE ${tables.map(t=>`public.${t}`).join(',')} IN ACCESS EXCLUSIVE MODE;
    DO $$ BEGIN IF (SELECT count(*) FROM auth.users)<>${users.length} THEN RAISE EXCEPTION 'Account inventory changed'; END IF; END $$;
    UPDATE public.profiles SET archived_at=now();
    ${deletions.map(t=>`DELETE FROM public.${t};`).join('\n')}
    UPDATE public.member_status_tracking SET started_at='2022-12-01T00:00:00+08:00';
    UPDATE public.member_migration_tracking SET started_at='2023-01-01T00:00:00+08:00';`, 'clear-operational-data',()=>{
      const [r]=safeRead('SELECT (SELECT count(*) FROM public.members)::int members,(SELECT count(*) FROM public.services)::int services,(SELECT count(*) FROM public.profiles WHERE archived_at IS NULL)::int active_profiles;','clear-recovery');return r.members===0&&r.services===0&&r.active_profiles===0;
    });
  receipt.oldAccountIds=users.map(u=>u.id);receipt.phase='cleared';save();
}
if(receipt.phase==='cleared') {
  const existing=await authUsers(ctx.client);
  for(const uid of receipt.oldAccountIds) {
    if(!existing.some(u=>u.id===uid)){if(!receipt.deletedAccounts.includes(uid))receipt.deletedAccounts.push(uid);continue;}
    const {error}=await ctx.client.auth.admin.deleteUser(uid);if(error)throw new Error(`Old account deletion failed (${error.status}); resume using the saved receipt.`);
    receipt.deletedAccounts.push(uid);save();
  }
  assert.equal((await authUsers(ctx.client)).length,0);receipt.phase='old-accounts-removed';save();
}
const saveCredentials=()=>{
  privateWrite(resolve(ctx.dir,'login-credentials.csv'),'Name,Role,Email,Password\n'+receipt.accounts.map(a=>[a.name,a.role,a.email,a.password].map(v=>`"${v.replaceAll('"','""')}"`).join(',')).join('\n')+'\n');
};
if(receipt.phase==='old-accounts-removed') {
  for(const spec of ACCOUNTS) {
    let account=receipt.accounts.find(a=>a.key===spec.key);
    if(!account){account={...spec,password:randomBytes(24).toString('base64url'),id:null};receipt.accounts.push(account);save();saveCredentials();}
    if(!account.id) {
      const existing=(await authUsers(ctx.client)).find(u=>u.email===account.email);
      if(existing){account.id=existing.id;const {error}=await ctx.client.auth.admin.updateUserById(existing.id,{password:account.password,user_metadata:{display_name:account.name},email_confirm:true});if(error)throw new Error('Account recovery failed');}
      else {const {data:result,error}=await ctx.client.auth.admin.createUser({email:account.email,password:account.password,email_confirm:true,user_metadata:{display_name:account.name}});if(error||!result.user)throw new Error(`Staff account creation failed (${error?.status}); credentials saved privately.`);account.id=result.user.id;}
      save();saveCredentials();
    }
    const {error}=await ctx.client.from('profiles').update({display_name:account.name,archived_at:new Date().toISOString()}).eq('id',account.id);if(error)throw new Error('Could not keep account inactive during seeding');
  }
  receipt.phase='new-accounts-created';save();
}
const accountId=key=>receipt.accounts.find(a=>a.key===key).id;
if(receipt.phase==='new-accounts-created') {
  const sql=insert('church_branches',data.branches)+insert('service_types',data.serviceTypes)+insert('members',data.members)+insert('services',data.services)+
    'DELETE FROM public.member_status_counts;'+insert('member_status_counts',data.statusChanges)+
    insert('member_migrations',data.migrations.map(m=>({...m,recorded_by:accountId('admin')})))+
    insert('baptism_records',data.baptisms.map(b=>({...b,recorded_by:accountId(b.baptism_type==='water'?'evangelism':'spiritualministries')})))+
    insert('member_follow_ups',data.followUps.map(f=>({...f,created_by:accountId('pastor')})))+
    insert('account_members',receipt.accounts.map(a=>({user_id:a.id,member_id:data.staff[a.key],relationship:'member',can_view:true,can_edit:true})));
  transact(sql,'seed-core',()=>{const[r]=safeRead('SELECT (SELECT count(*) FROM public.members)::int members,(SELECT count(*) FROM public.baptism_records)::int baptisms;','core-recovery');return r.members===data.members.length&&r.baptisms===data.baptisms.length;});
  receipt.phase='core-created';save();console.log('Members, families, services, baptisms, migration history and profile links created.');
}
if(receipt.phase==='core-created') {
  for(const [table,rows,recorder]of [['attendance_records',data.attendance,'usher'],['financial_contributions',data.contributions,'accounting']]) {
    for(let offset=0;offset<rows.length;offset+=5000) {
      const batch=rows.slice(offset,offset+5000),label=`${table}-${offset}`;
      if(receipt.chunks.includes(label))continue;
      // Deterministic IDs allow safe recovery after an ambiguous network response.
      const committed=()=>{const[r]=safeRead(`SELECT count(*)::int n FROM public.${table} WHERE id IN (${batch.map(r=>literal(r.id)).join(',')});`,`${label}-check`);assert(r.n===0||r.n===batch.length,'Unexpected partial transaction');return r.n===batch.length;};
      if(!committed())transact(insert(table,batch.map(r=>({...r,recorded_by:accountId(recorder)}))),`seed-${label}`,committed);
      receipt.chunks.push(label);save();console.log(`${table}: ${Math.min(offset+batch.length,rows.length)}/${rows.length}`);
    }
  }
  receipt.phase='records-created';save();
}
if(receipt.phase==='records-created') {
  query(ctx,'ANALYZE public.members; ANALYZE public.services; ANALYZE public.attendance_records; ANALYZE public.financial_contributions; ANALYZE public.baptism_records;','refresh-planner-statistics',true);
  // No account gains portal access until the complete dataset exists.
  transact(insert('user_branch_access',receipt.accounts.flatMap(a=>data.branches.map(b=>({user_id:a.id,church_branch_id:b.id}))))+
    insert('user_roles',receipt.accounts.flatMap(a=>[a.role,'member'].map(key=>({user_id:a.id,role_id:roles.find(r=>r.key===key).id}))))+
    `UPDATE public.profiles SET archived_at=NULL WHERE id IN (${receipt.accounts.map(a=>literal(a.id)).join(',')});`,'activate-accounts',()=>{const[r]=safeRead('SELECT count(*)::int n FROM public.user_roles;','activation-recovery');return r.n===12;});
  receipt.phase='activated';save();
}
assertCorePreserved(snapshot(ctx,'after-reset'));
assert.equal((await authUsers(ctx.client)).length,6);saveCredentials();
console.log(JSON.stringify({phase:receipt.phase,expected,credentials:relative(ROOT,resolve(ctx.dir,'login-credentials.csv')),receipt:relative(ROOT,receiptPath)}));
