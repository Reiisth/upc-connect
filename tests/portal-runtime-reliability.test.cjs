const test=require('node:test'),assert=require('node:assert/strict'),React=require('react');
const {loadTypeScript}=require('./helpers/load-typescript.cjs');
const {findElement}=require('./helpers/client-hooks.cjs');

function runtime(pathname='/portal/reports'){
 let now=100000,cursor=0,busy=false,fetcher=async()=>({ok:true,status:200,json:async()=>({userId:'actor',revision:'revision'})});
 const slots=[],effects=[],timeouts=new Map(),intervals=new Map(),events=new Map(),refreshes=[],replacements=[],reloads=[],requests=[];
 let timer=0;
 const Runtime=loadTypeScript('app/portal/PortalRuntime.tsx',{
  react:{...React,useRef:initial=>{const i=cursor++;return slots[i]??=( {current:initial} );},useState:initial=>{const i=cursor++;if(!(i in slots))slots[i]=initial;return[slots[i],v=>{slots[i]=v;}];},useEffect:callback=>effects.push(callback),useCallback:fn=>fn,useTransition:()=>[false,fn=>fn()]},
  'next/navigation':{usePathname:()=>pathname,useRouter:()=>({refresh:()=>refreshes.push(now),prefetch(){}})},
 },{
  Date:{now:()=>now},
  document:{visibilityState:'visible',querySelectorAll:()=>busy?[{getClientRects:()=>[{}]}]:[],addEventListener:(name,fn)=>events.set(name,fn),removeEventListener:name=>events.delete(name)},
  window:{location:{replace:path=>replacements.push(path),reload:()=>reloads.push(now)},addEventListener:(name,fn)=>events.set(name,fn),removeEventListener:name=>events.delete(name)},
  navigator:{},fetch:(...args)=>{requests.push(args);return fetcher(...args);},
  setTimeout:(fn,ms)=>{const id=++timer;timeouts.set(id,{fn,ms});return id;},clearTimeout:id=>timeouts.delete(id),
  setInterval:(fn,ms)=>{const id=++timer;intervals.set(id,{fn,ms});return id;},clearInterval:id=>intervals.delete(id),
 }).default;
 const render=()=>{cursor=0;return Runtime({userId:'actor',revision:'revision',routes:[],children:'Page'});};
 render();const cleanups=effects.splice(0).map(fn=>fn()).filter(Boolean);
 return{render,requests,refreshes,replacements,reloads,timeouts,async flush(){await new Promise(resolve=>setImmediate(resolve));},
  tick(){now+=30000;[...intervals.values()][0].fn();},focus(){events.get('focus')();},busy(value){busy=value;},fetch(value){fetcher=value;},
  timeout(){const target=[...timeouts.values()].find(t=>t.ms===10000);assert(target);target.fn();},cleanup(){cleanups.forEach(fn=>fn());}};
}

test('idle dashboards check revocations every 30 seconds and refresh data only every two minutes',async()=>{
 const h=runtime();h.tick();await h.flush();h.tick();await h.flush();
 assert.equal(h.requests.length,2);assert.equal(h.refreshes.length,0);
 h.tick();await h.flush();assert.equal(h.refreshes.length,0);
 h.tick();await h.flush();assert.equal(h.requests.length,4);assert.equal(h.refreshes.length,1);h.cleanup();
 const focused=runtime();focused.tick();await focused.flush();focused.focus();await focused.flush();assert.equal(focused.refreshes.length,1);focused.cleanup();
 const loading=runtime();loading.busy(true);for(let i=0;i<4;i++){loading.tick();await loading.flush();}assert.equal(loading.refreshes.length,0);loading.busy(false);loading.tick();await loading.flush();assert.equal(loading.refreshes.length,1);loading.cleanup();
});

test('idle member/static lists validate security without full page polling',async()=>{
 const h=runtime('/portal/members');for(let i=0;i<8;i++){h.tick();await h.flush();}assert.equal(h.requests.length,8);assert.equal(h.refreshes.length,0);
 h.focus();await h.flush();assert.equal(h.refreshes.length,1);h.cleanup();
});

test('live attendance/services preserve refreshes and loading work is not interrupted',async()=>{
 for(const path of ['/portal/attendance/service','/portal/services']){const h=runtime(path);h.busy(true);h.tick();await h.flush();assert.equal(h.requests.length,1);assert.equal(h.refreshes.length,0);h.busy(false);h.tick();await h.flush();assert.equal(h.refreshes.length,1);h.cleanup();}
});

test('stalled session checks time out, report interruption and permit a later retry',async()=>{
 const h=runtime();h.fetch((_url,{signal})=>new Promise((_resolve,reject)=>signal.addEventListener('abort',()=>reject(new Error('Aborted')))));
 h.tick();h.timeout();await h.flush();
 let tree=h.render();assert(findElement(tree,node=>node.props.role==='status'));
 h.fetch(async()=>({ok:true,status:200,json:async()=>({userId:'actor',revision:'revision'})}));
 findElement(tree,node=>node.props.children==='Retry').props.onClick();await h.flush();
 assert.equal(h.requests.length,2);tree=h.render();assert.equal(findElement(tree,node=>node.props.role==='status'),undefined);h.cleanup();
});

test('revoked sessions still redirect even while the page is loading',async()=>{
 for(const [status,target]of [[401,'/login'],[403,'/access-denied']]){const h=runtime();h.busy(true);h.fetch(async()=>({ok:false,status}));h.tick();await h.flush();assert.deepEqual(h.replacements,[target]);h.cleanup();}
 const h=runtime();h.fetch(async()=>({ok:true,status:200,json:async()=>({userId:'other',revision:'revision'})}));h.tick();await h.flush();assert.equal(h.reloads.length,1);h.cleanup();
});

test('a portal page error offers recovery without exposing database or account details',()=>{
 const ErrorPage=loadTypeScript('app/portal/error.tsx').default;
 let attempts=0;const tree=ErrorPage({reset:()=>{attempts++;},error:new Error('PRIVATE_DATABASE_RECORD')});
 const state=findElement(tree,node=>node.props.title==='This page is temporarily unavailable');
 assert(state);state.props.action.props.onClick();assert.equal(attempts,1);
 const html=require('react-dom/server').renderToStaticMarkup(tree);
 assert.match(html,/role="alert"/);assert.match(html,/Try again/);assert.doesNotMatch(html,/PRIVATE_DATABASE_RECORD/);
});
