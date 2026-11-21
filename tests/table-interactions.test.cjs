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
const {Table,TableHeader,TableBody,TableRow,TableHead,TableCell}=loadTypeScript('components/ui/table.tsx',{'next/navigation':{useRouter:()=>({replace:url=>{navigation=url;}})}},globals);
const {TableFilters}=loadTypeScript('components/ui/table-filters.tsx',{},globals);
const {compareTableValues}=loadTypeScript('lib/table-values.ts');
const h=React.createElement;
async function mount(element){const host=document.createElement('div');document.body.append(host);const root=createRoot(host);await act(async()=>root.render(element));return{host,async close(){await act(async()=>root.unmount());host.remove();}};}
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
 try{await act(async()=>ui.host.querySelectorAll('thead button')[1].click());const url=new URL(navigation,win.location.origin);assert.equal(url.searchParams.get('sort'),'member_asc');assert.equal(url.searchParams.get('page'),'1');assert.equal(url.searchParams.get('status'),'active');}finally{await ui.close();}
});
test('sorting an editable group preserves its heading and input values',async()=>{
 const ui=await mount(h(Table,null,h(TableHeader,null,h(TableRow,null,h(TableHead,null,'Field'))),h(TableBody,null,h(TableRow,null,h(TableCell,{colSpan:1},'Group heading')),h(TableRow,{key:'z'},h(TableCell,{'data-sort-value':'Zulu'},h('input',{defaultValue:'Zulu'}))),h(TableRow,{key:'a'},h(TableCell,{'data-sort-value':'Alpha'},h('input',{defaultValue:'Alpha'}))))));
 try{await act(async()=>ui.host.querySelector('thead button').click());const rows=ui.host.querySelectorAll('tbody tr');assert.equal(rows[0].textContent,'Group heading');assert.equal(rows[1].querySelector('input').value,'Alpha');assert.equal(rows[2].querySelector('input').value,'Zulu');}finally{await ui.close();}
});
