/* eslint-disable @typescript-eslint/no-require-imports -- Exercise real table interactions in a DOM. */
const test=require('node:test'),assert=require('node:assert/strict');
const {JSDOM}=require('jsdom');
const win=new JSDOM('<!doctype html><html><body></body></html>',{url:'http://localhost/portal/services?status=active&page=3'}).window;
for(const key of ['window','document','HTMLElement','Event','navigator'])Object.defineProperty(globalThis,key,{configurable:true,value:key==='window'?win:win[key]});
globalThis.IS_REACT_ACT_ENVIRONMENT=true;
const React=require('react'),{act}=React,{createRoot}=require('react-dom/client');
const {loadTypeScript}=require('./helpers/load-typescript.cjs');
let navigation;
const globals={window:win,document:win.document,Event:win.Event};
const {Table,TableHeader,TableBody,TableRow,TableHead,TableCell}=loadTypeScript('components/ui/table.tsx',{'next/link':{__esModule:true,default:props=>React.createElement('a',{href:props.href},props.children)},'next/navigation':{useRouter:()=>({replace:url=>{navigation=url;}})}},globals);
const {TableFilters}=loadTypeScript('components/ui/table-filters.tsx',{},globals);
const {compareTableValues}=loadTypeScript('lib/table-values.ts');
const h=React.createElement;
async function mount(element){const host=document.createElement('div');document.body.append(host);const root=createRoot(host);await act(async()=>root.render(element));return{host,async close(){await act(async()=>root.unmount());host.remove();}};}

test('row actions stay collapsed for editable rows and expose no trigger for view-only rows',async()=>{
 let pressed=0;
 const ui=await mount(h(Table,null,
  h(TableHeader,null,h(TableRow,null,h(TableHead,null,'Name'),h(TableHead,{'data-actions-column':true,'aria-label':'Row actions'}))),
  h(TableBody,null,
   h(TableRow,null,h(TableCell,null,'Editable'),h(TableCell,{'data-label':'Actions'},h('div',null,
    h('button',{type:'button',onClick:()=>pressed++},'Edit'),h('button',{type:'button'},'Archive')))),
   h(TableRow,null,h(TableCell,null,'Read only'),h(TableCell,{'data-label':'Actions'},h('span',null,'View only'))))));
 try{
  const triggers=ui.host.querySelectorAll('button[aria-haspopup=menu]');
  assert.equal(triggers.length,1);assert.equal(ui.host.querySelector('thead th:last-child').textContent,'');
  assert.equal(ui.host.querySelector('[role=menu]').hidden,true);
  triggers[0].getBoundingClientRect=()=>({left:160,right:192,top:40,bottom:72,width:32,height:32});
  await act(async()=>triggers[0].click());
  const menu=document.body.querySelector('[role=menu]');
  assert.equal(menu.parentElement,document.body);
  assert.equal(menu.hidden,false);assert.equal(menu.querySelectorAll('[role=menuitem]').length,2);
  await act(async()=>menu.querySelector('button').click());
  assert.equal(pressed,1);assert.equal(menu.hidden,true);assert.equal(document.activeElement,triggers[0]);
 }finally{await ui.close();}
});

function fixture(props={}){return h(Table,{stickyColumn:1,...props},h(TableHeader,null,h(TableRow,null,...['Amount','Member','Actions'].map(label=>h(TableHead,{key:label},label)))),h(TableBody,null,...[['9007199254740999.99','Zulu'],['9007199254740999.98','Alpha'],['-0.50','Middle']].map(([amount,name])=>h(TableRow,{key:name},h(TableCell,null,amount),h(TableCell,null,h('a',{href:`#${name}`},name)),h(TableCell,null,h('button',null,'Edit'))))));}
test('column sorting precedes pagination and persists without losing filters',async()=>{
 const ui=await mount(fixture({stateKey:'columnSort',pagination:{page:1,pageSize:2}}));
 try{
  const button=ui.host.querySelector('thead button');
  await act(async()=>button.click());
  assert.equal(ui.host.querySelector('tbody tr').textContent,'-0.50MiddleEdit');
  assert.equal(ui.host.querySelector('th').getAttribute('aria-sort'),'ascending');
  assert.equal(ui.host.querySelectorAll('thead button').length,2);
  let url=new URL(win.location.href);assert.equal(url.searchParams.get('status'),'active');assert.equal(url.searchParams.get('view.columnSort'),'"0_asc"');
  await act(async()=>button.click());assert.match(ui.host.querySelector('tbody tr').textContent,/9007199254740999.99Zulu/);
 }finally{await ui.close();}
 const restored=await mount(fixture({stateKey:'columnSort'}));try{assert.equal(restored.host.querySelector('th').getAttribute('aria-sort'),'descending');}finally{await restored.close();}
});
test('sticky identity cells, full precision numbers and truncated links retain their semantics',async()=>{
 const name='A very long member name that should retain its complete text in a tooltip';
 const ui=await mount(h(Table,{stickyColumn:1},h(TableHeader,null,h(TableRow,null,h(TableHead,null,'Amount'),h(TableHead,null,'Member'))),h(TableBody,null,h(TableRow,null,h(TableCell,null,'PHP 9,007,199,254,740,999.99'),h(TableCell,null,h('a',{href:'#member'},name))))));
 try{
  const [amount,member]=ui.host.querySelectorAll('td');
  assert.match(amount.className,/text-right/);assert.match(amount.className,/tabular-nums/);assert.equal(amount.querySelector('.truncate'),null);assert.equal(amount.textContent,'PHP 9,007,199,254,740,999.99');
  assert.match(ui.host.querySelector('th').className,/text-right/);assert.match(member.className,/sticky left-0/);assert.match(ui.host.querySelectorAll('th')[1].className,/top-0/);
  assert.equal(member.querySelector('a').getAttribute('href'),'#member');assert.equal(member.querySelector('.truncate').getAttribute('title'),name);
 }finally{await ui.close();}
 assert.equal(compareTableValues('PHP 9,007,199,254,740,999.99','PHP 9,007,199,254,740,999.98'),1);
 assert.equal(compareTableValues('-0.50','0'),-1);assert.equal(compareTableValues('-1.25','-1.5'),1);
});
test('filter disclosure keeps form values when closed and returns focus on Escape',async()=>{
 const ui=await mount(h('form',null,h(TableFilters,null,h('label',null,'Status',h('select',{name:'status',defaultValue:'active'},h('option',{value:'active'},'Active'))))));
 try{
  const trigger=ui.host.querySelector('button'),panel=ui.host.querySelector('[role=dialog]');
  assert.equal(panel.hidden,true);assert.equal(new win.FormData(ui.host.querySelector('form')).get('status'),'active');
  await act(async()=>trigger.click());assert.equal(panel.hidden,false);assert.equal(trigger.getAttribute('aria-expanded'),'true');
  await act(async()=>document.dispatchEvent(new win.KeyboardEvent('keydown',{key:'Escape',bubbles:true})));assert.equal(panel.hidden,true);assert.equal(document.activeElement,trigger);
 }finally{await ui.close();}
});
test('server sorting preserves filters and resets database pagination',async()=>{
 const ui=await mount(fixture({serverSort:{keys:['amount','member'],value:'member_desc'}}));
 try{await act(async()=>ui.host.querySelectorAll('thead button')[1].click());const url=new URL(navigation,win.location.origin);assert.equal(url.searchParams.get('sort'),null);assert.equal(url.searchParams.get('page'),'1');assert.equal(url.searchParams.get('status'),'active');}finally{await ui.close();}
});
test('sorting an editable group preserves its heading and input values',async()=>{
 const ui=await mount(h(Table,null,h(TableHeader,null,h(TableRow,null,h(TableHead,null,'Field'))),h(TableBody,null,h(TableRow,null,h(TableCell,{colSpan:1},'Group heading')),h(TableRow,{key:'z'},h(TableCell,{'data-sort-value':'Zulu'},h('input',{defaultValue:'Zulu'}))),h(TableRow,{key:'a'},h(TableCell,{'data-sort-value':'Alpha'},h('input',{defaultValue:'Alpha'}))))));
 try{await act(async()=>ui.host.querySelector('thead button').click());const rows=ui.host.querySelectorAll('tbody tr');assert.equal(rows[0].textContent,'Group heading');assert.equal(rows[1].querySelector('input').value,'Alpha');assert.equal(rows[2].querySelector('input').value,'Zulu');}finally{await ui.close();}
});


test('pinned shadows appear only after content scrolls beneath the pinned column or header',async()=>{
 const ui=await mount(fixture());
 try{
  const shell=ui.host.querySelector('.portal-table-shell'),head=ui.host.querySelector('thead'),row=ui.host.querySelector('tbody tr');
  ui.host.querySelector('thead th').getBoundingClientRect=()=>({width:100,bottom:50});
  head.getBoundingClientRect=()=>({bottom:20});let rowTop=60;row.getBoundingClientRect=()=>({top:rowTop});
  shell.scrollLeft=50;await act(async()=>shell.dispatchEvent(new win.Event('scroll')));assert.equal(shell.dataset.overlapX,'false');assert.equal(shell.dataset.overlapY,'false');
  shell.scrollLeft=120;rowTop=30;await act(async()=>shell.dispatchEvent(new win.Event('scroll')));assert.equal(shell.dataset.overlapX,'true');assert.equal(shell.dataset.overlapY,'true');
  shell.scrollLeft=0;rowTop=60;await act(async()=>shell.dispatchEvent(new win.Event('scroll')));assert.equal(shell.dataset.overlapX,'false');assert.equal(shell.dataset.overlapY,'false');
  assert.equal(ui.host.querySelectorAll('thead [data-pinned]').length,1);assert.equal(ui.host.querySelectorAll('tbody [data-pinned]').length,3);
 }finally{await ui.close();}
});

test('server-paginated member sorting and paging navigate immediately without scheduling a debounce',async()=>{
 const calls=[],timers=new Map();let serial=0;
 const router={replace:url=>calls.push(url)};
 const Members=loadTypeScript('app/portal/members/MembersTable.tsx',{
  'next/link':{__esModule:true,default:({children,...props})=>{delete props.prefetch;return h('a',props,children);}},
  '@/components/ui/select':{Select:({children,...props})=>h('select',props,children)},
  './select':{Select:({children,...props})=>h('select',props,children)},
  'next/navigation':{useRouter:()=>router},
  '@/components/portal-branch-context':{usePortalBranch:()=>({branchId:'a',branches:[{id:'a',name:'North'}]})},
  './actions':{disconnectMember:async()=>{}},
  './MemberArchiveControl':{MemberArchiveControl:()=>null},
 },{...globals,setTimeout:callback=>{timers.set(++serial,callback);return serial;},clearTimeout:id=>timers.delete(id)}).default;
 const filters=loadTypeScript('app/portal/members/list-filters.ts').parseMemberListFilters({page:'2',branch:'a'});
 const ui=await mount(h(Members,{members:[{id:'one',first_name:'Ana',middle_name:null,last_name:'Cruz',member_status:'active',account_status:'connected',profile_status:'completed',created_at:'2026-01-01',is_archived:false,church_branch:{id:'a',name:'North'}}],paging:{total:30,sourceCount:30,filters,branches:[{id:'a',name:'North'}]},canArchive:false,canLinkAccount:false}));
 try{
  assert.equal(calls.length,0);
  await act(async()=>[...ui.host.querySelectorAll('button')].find(button=>button.textContent==='Next').click());
  assert.equal(calls.length,1);assert.match(calls[0],/page=3/);assert.equal(timers.size,0);
  await act(async()=>ui.host.querySelector('button[aria-label="Sort by Name"]').click());
  assert.equal(calls.length,2);assert.match(calls[1],/sort=name_asc/);assert.doesNotMatch(calls[1],/page=/);assert.equal(timers.size,0);
  await act(async()=>[...ui.host.querySelectorAll('button')].find(button=>button.textContent==='Next').click());
  assert.equal(calls.length,3);
  const status=ui.host.querySelector('select[aria-label="Filter Member Status"]');
  await act(async()=>{status.value='inactive';status.dispatchEvent(new win.Event('change',{bubbles:true}));});
  assert.equal(calls.length,4);assert.match(calls[3],/status=inactive/);assert.doesNotMatch(calls[3],/page=/);assert.equal(timers.size,0);
  const search=ui.host.querySelector('input[type=search]');
  await act(async()=>{Object.getOwnPropertyDescriptor(win.HTMLInputElement.prototype,'value').set.call(search,'Ana');search.dispatchEvent(new win.Event('input',{bubbles:true}));});
  assert.equal(calls.length,4);assert.equal(timers.size,1,'only typing is debounced');
  assert.match(ui.host.textContent,/Updating members/);assert.match(ui.host.textContent,/Please wait/);assert.ok(ui.host.querySelector('[aria-busy=true][inert]'));
  await act(async()=>{for(const [id,callback] of timers){timers.delete(id);callback();}});
  assert.equal(calls.length,5);assert.match(calls[4],/search=Ana/);assert.equal(ui.host.querySelector('[aria-busy=true]'),null);

 }finally{await ui.close();}
});


test('third sort click removes the column override and restores the supplied default order',async()=>{
 const ui=await mount(fixture());
 try{
  const button=ui.host.querySelectorAll('thead button')[1];
  await act(async()=>button.click());assert.match(ui.host.querySelector('tbody tr').textContent,/Alpha/);
  await act(async()=>button.click());assert.match(ui.host.querySelector('tbody tr').textContent,/Zulu/);assert.equal(button.title,'Remove sorting and restore default order');
  await act(async()=>button.click());assert.equal(button.closest('th').getAttribute('aria-sort'),'none');assert.match(ui.host.querySelector('tbody tr').textContent,/Zulu/);assert.doesNotMatch(button.closest('th').className,/font-bold/);assert.match(ui.host.querySelectorAll('tbody tr')[1].textContent,/Alpha/);
 }finally{await ui.close();}
});

test('member sort keys use stored compound surnames before first names',()=>{
 const {memberNameSortKey}=loadTypeScript('lib/member-name.ts');
 const keys=[memberNameSortKey('Amy Zulu','Zulu'),memberNameSortKey('Zoe De la Cruz','De la Cruz'),memberNameSortKey('Ben Anderson','Anderson')];
 assert.deepEqual(keys.sort(compareTableValues),['Anderson, Ben Anderson','De la Cruz, Zoe De la Cruz','Zulu, Amy Zulu']);
 assert.equal(memberNameSortKey('Ana Cruz'),'Cruz, Ana Cruz');
});

test('filter trigger displays the applied count and removes its active state when cleared',async()=>{
 function Controls(){const [count,setCount]=React.useState(0);return h(TableFilters,{activeCount:count},h('button',{onClick:()=>setCount(2)},'Apply two filters'),h('button',{onClick:()=>setCount(0)},'Clear applied filters'));}
 const ui=await mount(h(Controls));
 try{
  const trigger=ui.host.querySelector('button');assert.equal(trigger.dataset.active,undefined);
  await act(async()=>trigger.click());
  await act(async()=>[...ui.host.querySelectorAll('button')].find(button=>button.textContent==='Apply two filters').click());
  assert.equal(trigger.dataset.active,'true');assert.equal(trigger.getAttribute('aria-label'),'Filters, 2 applied');assert.match(trigger.textContent,/Filters2/);
  await act(async()=>[...ui.host.querySelectorAll('button')].find(button=>button.textContent==='Clear applied filters').click());
  assert.equal(trigger.dataset.active,undefined);assert.equal(trigger.getAttribute('aria-label'),null);assert.equal(trigger.textContent,'Filters');
 }finally{await ui.close();}
});

test('mobile sort and desktop header both indicate direction and clear back to the default state',async()=>{
 const {TableSortMenu}=loadTypeScript('components/ui/table-sort-menu.tsx',{},globals);
 function Controls(){const [sort,setSort]=React.useState(null);return h(React.Fragment,null,h(TableSortMenu,{sort,onChange:setSort,columns:['Amount','Member']}),fixture({sort,onSortChange:setSort}));}
 const ui=await mount(h(Controls));
 try{
  const trigger=ui.host.querySelector('summary'),sort=ui.host.querySelector('[role=group][aria-label="Sort members"] button');
  assert.equal(trigger.dataset.active,undefined);
  await act(async()=>sort.click());assert.equal(trigger.dataset.active,'true');assert.match(trigger.getAttribute('aria-label'),/ascending/);assert.equal(ui.host.querySelector('thead th').getAttribute('aria-sort'),'ascending');assert.doesNotMatch(ui.host.querySelector('thead th').textContent,/Ascending/);
  await act(async()=>sort.click());assert.match(trigger.getAttribute('aria-label'),/descending/);assert.equal(ui.host.querySelector('thead th').getAttribute('aria-sort'),'descending');assert.doesNotMatch(ui.host.querySelector('thead th').textContent,/Descending/);
  await act(async()=>[...ui.host.querySelectorAll('button')].find(button=>button.textContent==='Default order').click());
  assert.equal(trigger.dataset.active,undefined);assert.equal(ui.host.querySelector('thead th').getAttribute('aria-sort'),'none');assert.doesNotMatch(ui.host.querySelector('thead th').textContent,/Ascending|Descending/);
 }finally{await ui.close();}
});

test('responsive record cards share table sorting and pagination without exposing collapsed actions', async()=>{
 const record=(name,amount)=>h(TableRow,{key:name,mobile:{title:name,avatarName:name,href:'#profile',linkLabel:'View Profile'}},h(TableCell,null,name),h(TableCell,null,amount),h(TableCell,null,h('button',null,'Edit Record')));
 const ui=await mount(h(Table,{mobileCards:true,mobileLabels:['Member','Amount','Actions'],pagination:{page:1,pageSize:2}},h(TableHeader,null,h(TableRow,null,...['Member','Amount','Actions'].map(label=>h(TableHead,{key:label},label)))),h(TableBody,null,record('Zulu','9007199254740999.99'),record('Alpha','9007199254740999.98'),record('Middle','-0.50'))));
 try{
  const desktop=()=>[...ui.host.querySelectorAll('[data-desktop-record]')];
  const mobile=()=>[...ui.host.querySelectorAll('[data-mobile-record]')];
  assert.equal(desktop().length,2);assert.equal(mobile().length,2);
  assert.match(mobile()[0].querySelector('summary').textContent,/Zulu/);
  assert.equal(mobile()[0].querySelector('summary button'),null);
  assert.equal(mobile()[0].querySelector('details').open,false);
  assert.equal(mobile()[0].querySelector('summary [role=img]').getAttribute('aria-label'),'Member initials');
  await act(async()=>ui.host.querySelector('thead button').click());
  assert.match(desktop()[0].textContent,/Alpha/);assert.match(mobile()[0].querySelector('summary').textContent,/Alpha/);
  assert.match(mobile()[0].querySelector('dd').textContent,/9007199254740999.98/);
  assert.match(mobile()[0].querySelector('dd').className,/whitespace-nowrap/);
  assert.equal(mobile()[0].querySelector('a').getAttribute('href'),'#profile');
  assert.equal(mobile()[0].querySelector('.mobile-record-actions button').textContent,'Edit Record');
 }finally{await ui.close();}
});

test('inactivity uses one search and summary for both groups and resets both pages on search', async()=>{
 win.history.replaceState(null,'','/portal/inactivity');
 const Monitoring=loadTypeScript('app/portal/inactivity/InactivityMonitoring.tsx',{'next/link':{__esModule:true,default:props=>h('a',{href:props.href},props.children)}},globals).default;
 const rows=Array.from({length:24},(_,i)=>({memberId:String(i),branchId:'a',memberName:`${i===0||i===12?'Match':'Other'} ${i}`,memberStatus:'active',calculationStatus:'evaluated',needsFollowUp:i<12,consecutiveAbsentWeeks:i<12?3:0,inactivityThresholdWeeks:3,recentEligibleWeeks:3,recentAttendedWeeks:i<12?0:3,recentAttendanceRate:i<12?0:100,lastAttendedDate:null}));
 const ui=await mount(h(Monitoring,{rows}));
 try{
  const summary=()=>ui.host.querySelector('[aria-label="Selected branch monitoring totals"]');
  const follow=()=>ui.host.querySelector('[aria-label="Members needing follow-up"]');
  const regular=()=>ui.host.querySelector('[aria-label="Regular members"]');
  assert.equal(ui.host.querySelectorAll('input[type=search]').length,1);
  assert.equal(ui.host.querySelectorAll('[aria-label="Selected branch monitoring totals"]').length,1);
  assert.match(summary().textContent,/Total Monitored24/);
  assert.equal(regular().closest('details').open,false);
  const sortTrigger=ui.host.querySelector('summary[aria-label="Sort inactivity"]');
  assert.equal(ui.host.querySelectorAll('.group\\/sort').length,1);
  assert.ok(sortTrigger.parentElement.parentElement.querySelector('button[aria-haspopup="dialog"]'));

  assert.equal(ui.host.querySelector('[id$="inactivity-status"]'),null);
  for(const section of [follow(),regular()]) await act(async()=>[...section.querySelectorAll('button')].find(b=>b.textContent==='Next').click());
  assert.match(follow().textContent,/Page 2 of 2/);assert.match(regular().textContent,/Page 2 of 2/);
  const search=ui.host.querySelector('input[type=search]');
  await act(async()=>{Object.getOwnPropertyDescriptor(win.HTMLInputElement.prototype,'value').set.call(search,'Match');search.dispatchEvent(new win.Event('input',{bubbles:true}));});
  assert.match(summary().textContent,/Total Monitored2/);
  for(const section of [follow(),regular()]){
   assert.equal(section.querySelectorAll('[data-desktop-record]').length,1);
   assert.match(section.textContent,/Page 1 of 1/);assert.doesNotMatch(section.textContent,/Other/);
  }
  await act(async()=>[...ui.host.querySelectorAll('button')].find(b=>b.getAttribute('aria-label')==='Clear filters'||b.textContent==='Clear filters').click());
  assert.match(summary().textContent,/Total Monitored24/);
  assert.match(follow().textContent,/Page 1 of 2/);assert.match(regular().textContent,/Page 1 of 2/);
  await act(async()=>ui.host.querySelector('[role="group"][aria-label="Sort inactivity"] button[aria-label="Sort by Member"]').click());
  for(const section of [follow(),regular()])assert.equal(section.querySelector('thead th').getAttribute('aria-sort'),'ascending');

 }finally{await ui.close();win.history.replaceState(null,'','/portal/inactivity');}
});

test('Members paginates preloaded results immediately without a server request and keeps mobile and desktop aligned',async()=>{
 win.history.replaceState(null,'','/portal/members?page=2');
 const calls=[];const router={replace:url=>calls.push(url)};
 const Members=loadTypeScript('app/portal/members/MembersTable.tsx',{
  'next/navigation':{useRouter:()=>router},
  '@/components/ui/select':{Select:({children,...props})=>h('select',props,children)},
  './select':{Select:({children,...props})=>h('select',props,children)},
  'next/link':{__esModule:true,default:props=>h('a',{href:props.href},props.children)},
  './actions':{disconnectMember:async()=>{}},
 },globals).default;
 const members=Array.from({length:23},(_,i)=>({id:String(i),first_name:`Member ${i}`,middle_name:null,last_name:'Cruz',member_status:'active',account_status:'connected',profile_status:'completed',created_at:'2026-01-01',is_archived:false,church_branch:{id:'a',name:'North'}}));
 const filters=loadTypeScript('app/portal/members/list-filters.ts').parseMemberListFilters({page:'2'});
 const ui=await mount(h(Members,{members,paging:{clientPagination:true,total:23,sourceCount:23,filters,branches:[]},canArchive:false,canLinkAccount:false}));
 try{
  const names=()=>[...ui.host.querySelectorAll('tbody td[data-label="Member"]')].map(cell=>cell.textContent);
  const cards=()=>[...ui.host.querySelectorAll('[aria-label="Member cards"] summary')].map(card=>card.textContent);
  assert.equal(names().length,10);assert.match(names()[0],/Member 10/);
  await act(async()=>[...ui.host.querySelectorAll('button')].find(b=>b.textContent==='Next').click());
  assert.equal(calls.length,0);assert.equal(names().length,3);assert.equal(cards().length,3);
  assert.match(names()[0],/Member 20/);assert.match(cards()[0],/Member 20/);
  assert.match(ui.host.textContent,/Showing 21-23 of 23/);assert.equal(new URL(win.location.href).searchParams.get('page'),'3');
  assert.equal(ui.host.querySelector('[aria-busy=true]'),null);
  await act(async()=>[...ui.host.querySelectorAll('button')].find(b=>b.textContent==='Previous').click());
  assert.equal(calls.length,0);assert.match(names()[0],/Member 10/);
  await act(async()=>ui.host.querySelector('thead button').click());
  assert.equal(calls.length,1);assert.match(calls[0],/sort=name_asc/);assert.doesNotMatch(calls[0],/page=/);
 }finally{await ui.close();win.history.replaceState(null,'','/portal/inactivity');}
});

test('Members searches, filters, and sorts the entire authorized loaded list locally while updating cards and URL',async()=>{
 win.history.replaceState(null,'','/portal/members?page=2');
 const calls=[],router={replace:url=>calls.push(url)};
 const Members=loadTypeScript('app/portal/members/MembersTable.tsx',{
  'next/navigation':{useRouter:()=>router},
  '@/components/ui/select':{Select:({children,...props})=>h('select',props,children)},
  './select':{Select:({children,...props})=>h('select',props,children)},
  'next/link':{__esModule:true,default:props=>h('a',{href:props.href},props.children)},
  './actions':{disconnectMember:async()=>{}},
 },globals).default;
 const members=Array.from({length:23},(_,i)=>({id:String(i),first_name:`Member ${i}`,middle_name:null,last_name:'Cruz',member_status:i%2?'inactive':'active',account_status:i%2?'no_account':'connected',profile_status:i%2?'incomplete':'completed',created_at:'2026-01-01',is_archived:i===22,church_branch:{id:'a',name:'North'}}));
 members[0]={...members[0],first_name:'Amy',last_name:'Zulu'};members[1]={...members[1],first_name:'Zoe',last_name:'Anderson'};
 const filters=loadTypeScript('app/portal/members/list-filters.ts').parseMemberListFilters({page:'2'});
 const ui=await mount(h(Members,{members,showMetrics:true,paging:{clientPagination:true,clientFiltering:true,total:23,sourceCount:23,filters,branches:[]},canArchive:false,canLinkAccount:false}));
 try{
  const totals=()=>ui.host.querySelector('[aria-label="Member totals"]').textContent;
  const names=()=>[...ui.host.querySelectorAll('tbody td[data-label="Member"]')].map(cell=>cell.textContent);
  const search=ui.host.querySelector('input[type=search]');
  const type=async value=>act(async()=>{Object.getOwnPropertyDescriptor(win.HTMLInputElement.prototype,'value').set.call(search,value);search.dispatchEvent(new win.Event('input',{bubbles:true}));});
  const select=async (selector,value)=>act(async()=>{const el=ui.host.querySelector(selector);el.value=value;el.dispatchEvent(new win.Event('change',{bubbles:true}));});
  assert.match(totals(),/Total Members22/);
  await act(async()=>ui.host.querySelector('thead button').click());
  assert.match(names()[0],/Zoe Anderson/);assert.match(ui.host.querySelector('[aria-label="Member cards"] summary').textContent,/Zoe Anderson/);
  assert.match(ui.host.textContent,/Page 1 of 3/);assert.equal(calls.length,0);
  await type('Cruz Member 20');
  assert.equal(names().length,1);assert.match(names()[0],/Member 20 Cruz/);
  assert.match(totals(),/Total Members1Active Members1Connected1Incomplete0/);
  assert.equal(new URL(win.location.href).searchParams.get('search'),'Cruz Member 20');
  await select('select[aria-label="Filter Member Status"]','inactive');
  assert.equal(names().length,0);assert.match(totals(),/Total Members0/);
  await act(async()=>ui.host.querySelector('button[aria-label="Clear filters"]').click());
  assert.match(totals(),/Total Members22/);
  await select('#members-archive-filter','archived');
  assert.equal(names().length,1);assert.match(names()[0],/Member 22 Cruz/);assert.match(totals(),/Total Members1/);
  assert.equal(new URL(win.location.href).searchParams.get('archive'),'archived');
  assert.equal(calls.length,0);assert.equal(ui.host.querySelector('[aria-busy=true]'),null);
 }finally{await ui.close();win.history.replaceState(null,'','/portal/inactivity');}
});


test('opening a filter or sort popup closes the other popup across toolbar instances',async()=>{
 const {TableSortMenu}=loadTypeScript('components/ui/table-sort-menu.tsx',{},globals);
 const ui=await mount(h('div',null,h(TableFilters,null,h('input',{defaultValue:'Keep filter'})),h(TableSortMenu,{sort:null,onChange(){},columns:['Member']}),h(TableFilters,null,h('input',{defaultValue:'Other filter'}))));
 try{
  const filters=[...ui.host.querySelectorAll('button[aria-haspopup="dialog"]')];
  const panels=[...ui.host.querySelectorAll('[role=dialog]')];
  const sort=ui.host.querySelector('details'),trigger=sort.querySelector('summary');
  await act(async()=>filters[0].click());assert.equal(panels[0].hidden,false);
  await act(async()=>trigger.click());assert.equal(sort.open,true);assert.equal(panels[0].hidden,true);
  await act(async()=>filters[0].click());assert.equal(sort.open,false);assert.equal(panels[0].hidden,false);
  await act(async()=>filters[1].click());assert.equal(panels[0].hidden,true);assert.equal(panels[1].hidden,false);
  assert.equal(panels[0].querySelector('input').value,'Keep filter');
 }finally{await ui.close();}
});
