/* eslint-disable @typescript-eslint/no-require-imports -- Actual server boundaries and client handlers. */
const test=require('node:test'),assert=require('node:assert/strict'),React=require('react');
const {loadTypeScript}=require('./helpers/load-typescript.cjs');
const {clientHooks,findElement}=require('./helpers/client-hooks.cjs');
const helpers=loadTypeScript('lib/portal-branch.ts');
const branches=[{id:'a',name:'North',isActive:true},{id:'b',name:'South',isActive:false}];

test('shared branch cookies are user-bound, authorized and resilient to stale or malformed values',()=>{
 const resolve=value=>helpers.resolvePortalBranch(value,'user',branches);
 assert.equal(resolve(JSON.stringify({userId:'user',branchId:'b'})),'b');
 for(const value of [undefined,'{', 'null','123',JSON.stringify({userId:'other',branchId:'a'}),JSON.stringify({userId:'user',branchId:'foreign'}),JSON.stringify({userId:'user',branchId:null})])assert.equal(resolve(value),null);
 const url=helpers.portalBranchSwitchUrl('/portal/members?branch=a&page=4&view.branchFilter=%22a%22&view.page=3&search=Ana&archive=all&returnTo=bad');
 assert.equal(url,'/portal/members?search=Ana&archive=all');
 const state=new URL(helpers.portalBranchSwitchUrl('/portal/follow-ups?view.filters='+encodeURIComponent(JSON.stringify({search:'Ana',branch:'a'}))),'http://test');
 assert.deepEqual(JSON.parse(state.searchParams.get('view.filters')),{search:'Ana',branch:''});
 assert.equal(helpers.portalPageName('/portal/services/new'),'Services');
});

test('view selection narrows reads without narrowing or expanding authorization scope',async()=>{
 let saved=JSON.stringify({userId:'user',branchId:'b'});
 const scope={branchIds:['a','b'],isSystemAdmin:false};
 const api=loadTypeScript('lib/portal-branch-server.ts',{
  './auth':{requireActiveAccount:async()=>({user:{id:'user'}})},
  './branch-access':{getUserBranchScope:async()=>scope},
  './historical-records':{getHistoricalRecordBranches:async received=>{assert.equal(received,scope);return branches;}},
  './supabase/admin':{createAdminClient:()=>({})},
  'next/headers':{cookies:async()=>({get:()=>({value:saved})})},
 });
 assert.equal((await api.getPortalBranchContext()).scope,scope);
 assert.deepEqual(Array.from(await api.selectPortalBranches(branches),row=>row.id),['b']);
 assert.equal((await api.selectPortalBranches([branches[0]])).length,0,'A closed selection must never fall back to all active branches');
 saved=JSON.stringify({userId:'user',branchId:'foreign'});
 assert.deepEqual(Array.from(await api.selectPortalBranches(branches),row=>row.id),['a','b']);
 assert.deepEqual(scope.branchIds,['a','b']);
});

test('page branch filters appear only in the all-branches view', () => {
 const {renderToStaticMarkup}=require('react-dom/server');
 let branchId=null;
 const {PageBranchFilter}=loadTypeScript('components/ui/page-branch-filter.tsx',{
  '@/components/portal-branch-context':{usePortalBranch:()=>({branchId,branches})},
 });
 const render=()=>renderToStaticMarkup(React.createElement(PageBranchFilter,{name:'branch',defaultValue:'b'}));
 assert.match(render(), /<option value="b" selected="">South<\/option>/);
 assert.match(render(), /All branches/);
 branchId='a';
 assert.equal(render(),'');
});

test('contribution branch filters narrow authorized reads and cannot override the global branch', async () => {
 let branchId=null;
 const {refreshContributionList}=loadTypeScript('app/portal/contributions/list-actions.ts',{
  '@/lib/portal-branch-server':{getPortalBranchId:async()=>branchId,selectPortalBranches:async rows=>rows.filter(row=>!branchId||row.id===branchId)},
  '@/lib/historical-records':{getHistoricalRecordBranches:async()=>branches},
  '@/lib/supabase/admin':{createAdminClient:()=>({})},
  './access':{requireContributionsPermission:async()=>({})},
  './list-data':{loadContributionListPage:async(_admin,_access,rows,_query,selected)=>[rows.map(row=>row.id),selected]},
 });
 assert.deepEqual(await refreshContributionList({},'b'),[['b'],'b']);
 await assert.rejects(refreshContributionList({},'outside'),/outside your access/);
 branchId='a';
 assert.deepEqual(await refreshContributionList({},'b'),[['a'],'a']);
});

test('branch switch action rejects unauthorized choices, persists All and clears selection on logout',async()=>{
 const writes=[];let signedOut=false;
 const api=loadTypeScript('app/portal/actions.ts',{
  '@/lib/portal-branch-server':{getPortalBranchContext:async()=>({userId:'user',branches})},
  'next/headers':{cookies:async()=>({set:(...args)=>writes.push(args),delete:key=>writes.push(['delete',key])})},
  '@/lib/supabase/server':{createClient:async()=>({auth:{signOut:async()=>{signedOut=true;}}})},
  'next/navigation':{redirect:path=>{throw Error(path);}},
 });
 assert.ok((await api.selectPortalBranch('foreign')).error);assert.equal(writes.length,0);
 assert.equal((await api.selectPortalBranch('a')).error,null);
 assert.deepEqual(JSON.parse(writes[0][1]),{userId:'user',branchId:'a'});assert.equal(writes[0][2].httpOnly,true);
 await api.selectPortalBranch('all');assert.equal(JSON.parse(writes[1][1]).branchId,null);
 await assert.rejects(api.logoutPortal(),/\/login/);assert.equal(signedOut,true);assert.equal(writes.at(-1)[0],'delete');
});

test('responsive shell exposes page, account and sidebar display choices and refreshes branch context',async()=>{
 const calls=[],savedModes=[];
 let pathname='/portal/reports';
 const h=clientHooks('app/portal/PortalFrame.tsx',{
  '@/components/portal-branch-context':{PortalBranchContext:React.createContext({})},
  'next/navigation':{usePathname:()=>pathname,useRouter:()=>({replace:(...args)=>calls.push(args),refresh:()=>calls.push('refresh')})},
  './actions':{selectPortalBranch:async value=>{calls.push(value);return {error:null};},logoutPortal:async()=>{}},
 },'default',{localStorage:{setItem:(key,value)=>savedModes.push([key,value])},window:{location:{href:'http://test/portal/reports?branch=a&page=3&range=last_7_days'}}});
 const props={userId:'user',identity:{displayName:'Ana Cruz',roles:[{key:'pastor',displayName:'Pastor'}]},branches,branchId:null,children:'Page data'};
 let tree=h.render(props);
 assert.ok(findElement(tree,e=>e.props['aria-label']==='Account menu for Ana Cruz'));
 const sidebar = () => findElement(tree,e=>e.props['data-sidebar-mode']!==undefined);
 assert.ok(findElement(sidebar(),e=>e.props['aria-label']==='Sidebar display: Expanded'));
 assert.equal(findElement(tree,e=>e.props['aria-label']==='Collapse sidebar'),undefined);
 const choices = () => findElement(sidebar(),e=>typeof e.props.onValueChange==='function');
 for (const mode of ['collapsed','hover','expanded']) {
  choices().props.onValueChange(mode);
  tree=h.render(props);
  assert.equal(sidebar().props['data-sidebar-mode'],mode);
 }
 assert.deepEqual(savedModes,[['upc-sidebar:user','collapsed'],['upc-sidebar:user','hover'],['upc-sidebar:user','expanded']]);
 pathname='/portal/members/123';
 const unregister=tree.props.value({pathname,title:'Member Details',backHref:'/portal/members?search=Cruz',backLabel:'Back to Members'});
 tree=h.render(props);
 const back=findElement(tree,e=>e.props['aria-label']==='Back to Members');
 assert.equal(back.props.href,'/portal/members?search=Cruz');
 assert.equal(back.type.name,'ContextBackLink');
 assert.ok(findElement(tree,e=>e.props.children==='Member Details'&&e.type==='p'));
 pathname='/portal/reports';
 tree=h.render(props);
 assert.equal(findElement(tree,e=>e.props['aria-label']==='Back to Members'),undefined);
 unregister();
 // The cookie action updates context; only obsolete URL filters need navigation.
 findElement(tree,e=>e.props['aria-label']==='Current branch throughout the portal').props.onChange({target:{value:'b'}});
 await h.settle();assert.equal(calls[0],'b');
 assert.equal(calls[1][0],'/portal/reports?range=last_7_days');assert.equal(calls.length,2);
 tree=h.render(props);assert.equal(findElement(tree,e=>e.props.role==='alert'),undefined);
});

test('a clean branch-switch URL relies on the cookie action without duplicate dashboard requests',async()=>{
 const calls=[];
 const h=clientHooks('app/portal/PortalFrame.tsx',{
  '@/components/portal-branch-context':{PortalBranchContext:React.createContext({})},
  'next/navigation':{usePathname:()=>'/portal/reports',useRouter:()=>({replace:()=>calls.push('navigate'),refresh:()=>calls.push('refresh')})},
  './actions':{selectPortalBranch:async value=>{calls.push(value);return {error:null};},logoutPortal:async()=>{}},
 },'default',{window:{location:{href:'http://test/portal/reports?range=last_30_days'}}});
 const tree=h.render({userId:'user',identity:{displayName:'Ana',roles:[]},branches,branchId:null,children:'Page data'});
 findElement(tree,e=>e.props['aria-label']==='Current branch throughout the portal').props.onChange({target:{value:'b'}});
 await h.settle();assert.deepEqual(calls,['b']);
});

test('top bar shows the pending Members destination and keeps it while page data loads',()=>{
 let pathname='/portal/members';
 const h=clientHooks('app/portal/PortalFrame.tsx',{
  '@/components/portal-branch-context':{PortalBranchContext:React.createContext({})},
  'next/navigation':{usePathname:()=>pathname},
  './actions':{selectPortalBranch:async()=>({error:null}),logoutPortal:async()=>{}},
 },'default',{window:{location:{pathname}}});
 const props={userId:'user',identity:{displayName:'Ana',roles:[]},branches,branchId:null,children:'Loading page'};
 const title=tree=>findElement(tree,e=>e.type==='p'&&e.props.className?.includes('portal-topbar-title')).props.children;
 let tree=h.render(props);
 assert.equal(title(tree),'Members');
 const cancel=tree.props.children.props.value('/portal/members/new');
 tree=h.render(props);
 assert.equal(title(tree),'New Member');
 assert.equal(findElement(tree,e=>e.props['aria-label']==='Back to Members').props.href,'/portal/members');
 cancel();
 tree=h.render(props);
 assert.equal(title(tree),'Members');
 const settle=tree.props.children.props.value('/portal/members/123');
 pathname='/portal/members/123';
 settle();
 tree=h.render(props);
 assert.equal(title(tree),'Member Records');
});

test('switching branches displays a loading notice and blocks stale content until completion',async()=>{
 let release;const result=new Promise(resolve=>{release=resolve;});
 const h=clientHooks('app/portal/PortalFrame.tsx',{
  '@/components/portal-branch-context':{PortalBranchContext:React.createContext({})},
  'next/navigation':{usePathname:()=>'/portal/members',useRouter:()=>({replace(){},refresh(){}})},
  './actions':{selectPortalBranch:()=>result,logoutPortal:async()=>{}},
 },'default',{window:{location:{href:'http://test/portal/members'}}});
 const props={userId:'user',identity:{displayName:'Ana',roles:[]},branches,branchId:'a',children:'Previous branch records'};
 let tree=h.render(props);
 findElement(tree,e=>e.props['aria-label']==='Current branch throughout the portal').props.onChange({target:{value:'b'}});
 tree=h.render(props);
 const loading=findElement(tree,e=>e.type.name==='LoadingOverlay');assert.ok(loading);assert.equal(loading.props.page,true);assert.match(loading.props.title,/Switching branch/);assert.match(loading.props.description,/Please wait/);
 assert.ok(findElement(tree,e=>e.props.inert===true&&e.props['aria-busy']===true));
 assert.equal(findElement(tree,e=>e.props['aria-label']==='Current branch throughout the portal').props.disabled,true);
 release({error:null});await h.settle();tree=h.render(props);
 assert.equal(findElement(tree,e=>e.type.name==='LoadingOverlay'),undefined);assert.equal(findElement(tree,e=>e.props.inert===true),undefined);
});

test('failed branch changes remove the loading notice and announce the failure',async()=>{
 const h=clientHooks('app/portal/PortalFrame.tsx',{
  '@/components/portal-branch-context':{PortalBranchContext:React.createContext({})},
  'next/navigation':{usePathname:()=>'/portal/members',useRouter:()=>({replace(){throw Error('Should not navigate');},refresh(){}})},
  './actions':{selectPortalBranch:async()=>({error:'Unable to select this branch.'}),logoutPortal:async()=>{}},
 },'default',{window:{location:{href:'http://test/portal/members'}}});
 const props={userId:'user',identity:{displayName:'Ana',roles:[]},branches,branchId:'a',children:'Previous branch records'};
 let tree=h.render(props);findElement(tree,e=>e.props['aria-label']==='Current branch throughout the portal').props.onChange({target:{value:'b'}});
 await h.settle();tree=h.render(props);assert.equal(findElement(tree,e=>e.type.name==='LoadingOverlay'),undefined);assert.match(findElement(tree,e=>e.props.role==='alert').props.children,/Unable to select/);
});

test('summary refreshes use the shared branch instead of all authorized branches',async()=>{
 for(const [entry,permission,loader,exportName] of [
  ['contributions','requireContributionsPermission','loadModuleSummary','refreshContributionSummary'],
  ['baptisms','requireBaptismPermission','loadModuleSummary','refreshBaptismSummary'],
 ]){
  const calls=[];
  const api=loadTypeScript(`app/portal/${entry}/dashboard-actions.ts`,{
   './access':{[permission]:async()=>({branchIds:['a','b']})},
   '@/lib/supabase/admin':{createAdminClient:()=>({})},
   '@/lib/historical-records':{getHistoricalRecordBranches:async()=>branches},
   '@/lib/portal-branch-server':{selectPortalBranches:async values=>values.filter(row=>row.id==='a')},
   '@/lib/module-summary':{[loader]:async(...args)=>calls.push(args)},
  });
  await api[exportName]('2026-11-01','2026-11-30');assert.deepEqual(Array.from(calls[0][2]),['a']);
 }
});
