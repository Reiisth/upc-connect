/* eslint-disable @typescript-eslint/no-require-imports -- Scoped aggregate regression tests. */
const test=require('node:test'),assert=require('node:assert/strict');
const {loadTypeScript}=require('./helpers/load-typescript.cjs');
function harness({selected=null,denied=false,scope=['a','b'],failed=false}={}){
 const calls=[];
 const departments=[{id:'y',name:'Youth',is_active:true},{id:'w',name:'Women',is_active:true},{id:'z',name:'Empty',is_active:true},{id:'i',name:'Former',is_active:false},{id:'x',name:'Unused former',is_active:false}];
 const members=[['a','y','2020-01-01T00:00:00Z',false],['a','w','2026-11-25T15:59:59Z',false],['a','w','2026-11-25T16:00:00Z',false],['a','y','2020-01-01T00:00:00Z',true],['outside','y','2020-01-01T00:00:00Z',false],['b','y','2020-01-01T00:00:00Z',false],['a',null,'2020-01-01T00:00:00Z',false],['a','i','2020-01-01T00:00:00Z',false]].map(([church_branch_id,department_id,created_at,is_archived])=>({church_branch_id,department_id,created_at,is_archived}));
 class Query{
  constructor(table){this.table=table;this.filters=[];this.first=0;this.last=Infinity;}
  select(columns,options){calls.push({table:this.table,columns,options});return this;}
  in(key,values){this.filters.push(row=>values.includes(row[key.replace('members.','')]));return this;}
  eq(key,value){this.filters.push(row=>row[key.replace('members.','')]===value);return this;}
  is(key,value){return this.eq(key,value);}
  lte(key,value){calls.push({key,value});this.filters.push(row=>Date.parse(row[key.replace('members.','')])<=Date.parse(value));return this;}
  order(){return this;}range(first,last){this.first=first;this.last=last;return this;}
  then(resolve,reject){let data,count=null;if(this.table==='church_branches')data=scope.map(id=>({id,name:id,is_active:true}));else if(this.table==='departments')data=departments.map(department=>({...department,members:[{count:members.filter(row=>row.department_id===department.id&&this.filters.every(filter=>filter(row))).length}]}));else{count=members.filter(row=>this.filters.every(filter=>filter(row))).length;data=null;}return Promise.resolve({data:data?.slice(this.first,this.last+1)??null,count,error:failed&&this.table==='members'?{message:'PRIVATE'}:null}).then(resolve,reject);}
 }
 const api=loadTypeScript('lib/analytics/server.ts',{'@/lib/permissions-server':{requirePermission:async permission=>{assert.equal(permission,'reports.view');if(denied)throw Error('Denied');return{user:{id:'actor'}};}},'@/lib/branch-access':{getUserBranchScope:async()=>({branchIds:scope,isSystemAdmin:false})},'@/lib/portal-branch-server':{getPortalBranchId:async()=>selected},'@/lib/supabase/admin':{createAdminClient:()=>({from:table=>new Query(table)})}});
 return{api,calls};
}
const range={preset:'custom',from:'2026-11-01',to:'2026-11-25'};
test('department counts honor branch scope, end-date Manila cutoff, archives, zero departments and unassigned members',async()=>{
 const h=harness({selected:'a'});const rows=await h.api.getDepartmentMemberCounts({range});
 assert.deepEqual(JSON.parse(JSON.stringify(rows)),[{id:'i',name:'Former',count:1},{id:'w',name:'Women',count:1},{id:'y',name:'Youth',count:1},{id:'z',name:'Empty',count:0},{id:null,name:'Unassigned',count:1}]);
 assert.ok(h.calls.some(call=>call.value==='2026-11-25T23:59:59.999999+08:00'));assert.ok(h.calls.some(call=>call.columns==='id,name,is_active,members(count)'));assert.ok(h.calls.some(call=>call.options?.head===true));
 const all=await harness().api.getDepartmentMemberCounts({range});assert.equal(all.find(row=>row.id==='y').count,2);
 const differentStart=await h.api.getDepartmentMemberCounts({range:{...range,from:'2026-11-25'}});assert.equal(differentStart.find(row=>row.id==='y').count,1,'earlier members remain in department totals');
});
test('department aggregates reject unauthorized branches and fail without inventing zero counts',async()=>{
 await assert.rejects(harness({denied:true}).api.getDepartmentMemberCounts({range}),/Denied/);
 await assert.rejects(harness().api.getDepartmentMemberCounts({range,branchId:'outside'}),/outside your access/);
 await assert.rejects(harness({selected:'a'}).api.getDepartmentMemberCounts({range,branchId:'b'}),/branch has changed/);
 await assert.rejects(harness({failed:true}).api.getDepartmentMemberCounts({range}),/could not be loaded/);
 assert.equal((await harness({scope:[]}).api.getDepartmentMemberCounts({range})).length,0);
});
