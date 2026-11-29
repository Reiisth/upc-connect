const test=require('node:test'),assert=require('node:assert/strict');
const {loadTypeScript}=require('./helpers/load-typescript.cjs');

function harness(){
 let actor='a',profileFailure=false,roleFailure=false,permissionGate=null;
 const reads=[],caches=[];
 const db={
  profiles:[{id:'a',archived_at:null,display_name:'Ana'},{id:'b',archived_at:null,display_name:'Ben'}],
  user_roles:[{user_id:'a',role_id:'care',roles:{key:'care',name:'care',display_name:'Care',is_active:true}},
   {user_id:'a',role_id:'admin',roles:{key:'system_admin',name:'system_admin',display_name:'Administrator',is_active:false}},
   {user_id:'b',role_id:'pastor',roles:{key:'pastor',name:'pastor',display_name:'Pastor',is_active:true}}],
  role_permissions:[{role_id:'care',permissions:{key:'members.view',is_active:true}},{role_id:'care',permissions:{key:'invented.key',is_active:true}},
   {role_id:'care',permissions:{key:'reports.view',is_active:false}},{role_id:'pastor',permissions:{key:'reports.view',is_active:true}}],
  user_branch_access:[{user_id:'a',church_branch_id:'one',church_branch:{name:'One',is_active:true}},{user_id:'b',church_branch_id:'two',church_branch:{name:'Two',is_active:true}}],
  church_branches:[{id:'one',name:'One',is_active:true},{id:'two',name:'Two',is_active:true}],
 };
 const cache=fn=>{const memo=new Map();caches.push(memo);return(...args)=>{const key=JSON.stringify(args);if(!memo.has(key))memo.set(key,fn(...args));return memo.get(key);};};
 class Query{
  constructor(table){this.table=table;this.rows=[...db[table]];this.filters=[];}
  value(row,key){return key.split('.').reduce((r,k)=>r?.[k],row);}
  select(columns){this.columns=columns;return this;}
  eq(key,value){this.filters.push([key,value]);this.rows=this.rows.filter(row=>this.value(row,key)===value);return this;}
  in(key,values){this.rows=this.rows.filter(row=>values.includes(row[key]));return this;}
  order(){return this;}
  async result(single=false){
   reads.push({table:this.table,filters:this.filters,columns:this.columns});
   if(this.table==='role_permissions'&&permissionGate)await permissionGate;
   if(this.table==='profiles'&&profileFailure||this.table==='user_roles'&&roleFailure)return{data:null,error:{message:'Private database detail'}};
   return{data:single?this.rows[0]??null:this.rows,error:null};
  }
  maybeSingle(){return this.result(true);}
  then(resolve,reject){return this.result().then(resolve,reject);}
 }
 const client={from:table=>new Query(table),auth:{getUser:async()=>{reads.push({table:'auth'});return{data:{user:actor?{id:actor,user_metadata:{}}:null},error:null};}}};
 let api;
 api=loadTypeScript('tests/fixtures/request-context.ts',{
  react:{...require('react'),cache},
  'next/navigation':{redirect:path=>{throw new Error(`redirect:${path}`);}},
  '@/lib/supabase/admin':{createAdminClient:()=>client},'@/lib/supabase/server':{createClient:async()=>client},
  '@/lib/portal-branch-server':{getPortalBranchContext:async()=>{const account=await api.getActiveAccount();const scope=await api.getUserBranchScope(account.user.id);return{scope,branches:db.church_branches.filter(b=>scope.branchIds.includes(b.id)),branchId:null};}},
  './PortalNavigation':{__esModule:true,default:()=>null,getPortalNavigationRoutes:()=>[]},
  './PortalRuntime':{__esModule:true,default:()=>null},'./PortalFrame':{__esModule:true,default:()=>null},
 });
 return{api,db,reads,nextRequest(){caches.forEach(m=>m.clear());},actor(value){actor=value;},failProfile(){profileFailure=true;},failRoles(){roleFailure=true;},
  holdPermissions(){let release;permissionGate=new Promise(resolve=>{release=resolve;});return release;}};
}

test('one portal render shares profile and active-role metadata across identity, permissions and scope',async()=>{
 const h=harness(),release=h.holdPermissions();
 const shell=h.api.PortalLayout({children:'Content'}),pending=shell.props.children.type(shell.props.children.props);
 await new Promise(resolve=>setImmediate(resolve));
 assert(h.reads.some(r=>r.table==='role_permissions'));
 assert(h.reads.some(r=>r.table==='user_branch_access'),'scope/identity work must start before permission metadata finishes');
 release();await pending;
 assert.equal(h.reads.filter(r=>r.table==='auth').length,1);
 assert.equal(h.reads.filter(r=>r.table==='profiles').length,1);
 assert.equal(h.reads.filter(r=>r.table==='user_roles').length,1);
 assert.equal(h.reads.filter(r=>r.table==='role_permissions').length,1);
 assert.equal(h.reads.filter(r=>r.table==='user_branch_access').length,1,'Identity must not repeat the branch assignment query');
 assert.deepEqual(Array.from(await h.api.getCurrentUserPermissions()),['members.view']);
 assert.equal((await h.api.getPortalUserContext('a','fallback')).displayName,'Ana');
 assert.equal((await h.api.getUserBranchScope('a')).isSystemAdmin,false);
});

test('shared privileged metadata cannot resolve another actor or a missing/archived account',async()=>{
 const h=harness();
 assert.deepEqual(Array.from(await h.api.getCurrentUserRoleLinks('b')),[]);
 assert.deepEqual(Array.from(await h.api.getCurrentUserPermissions('b')),[]);
 assert.deepEqual(Array.from((await h.api.getUserBranchScope('b')).branchIds),[]);
 await assert.rejects(h.api.getPortalUserContext('b','Other'),/Unable to load account context/);
 assert(!h.reads.some(r=>r.table==='user_roles'));
 h.db.profiles[0].archived_at='2026-11-29';h.nextRequest();
 assert.deepEqual(Array.from(await h.api.getCurrentUserRoleLinks()),[]);
 await assert.rejects(h.api.requirePermission('members.view'),/redirect:\/access-denied/);
 assert.deepEqual(Array.from((await h.api.getUserBranchScope('a')).branchIds),[]);
 const missing=harness();missing.failProfile();assert.deepEqual(Array.from(await missing.api.getCurrentUserRoleLinks()),[]);
 const broken=harness();broken.failRoles();await assert.rejects(broken.api.requirePermission('members.view'),/redirect:\/access-denied/);
});

test('a new request immediately sees revocations and a changed account rather than a process cache',async()=>{
 const h=harness();assert.deepEqual(Array.from(await h.api.getCurrentUserPermissions()),['members.view']);
 h.db.user_roles[0].roles.is_active=false;h.nextRequest();assert.deepEqual(Array.from(await h.api.getCurrentUserPermissions()),[]);
 h.actor('b');h.nextRequest();assert.deepEqual(Array.from(await h.api.getCurrentUserPermissions()),['reports.view']);
 assert.deepEqual(Array.from((await h.api.getUserBranchScope('b')).branchIds),['two']);
 assert.equal((await h.api.getPortalUserContext('b','fallback')).displayName,'Ben');
 assert.equal(h.reads.filter(r=>r.table==='user_roles').length,3);
});
