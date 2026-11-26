/* eslint-disable @typescript-eslint/no-require-imports -- Shared context and real filter handler regressions. */
const test=require('node:test'),assert=require('node:assert/strict'),React=require('react');
const {renderToStaticMarkup}=require('react-dom/server');
const {loadTypeScript}=require('./helpers/load-typescript.cjs');
const {clientHooks,findElement}=require('./helpers/client-hooks.cjs');

test('branch card follows the global branch and preserves all-branch and no-access states',()=>{
 const branches=[{id:'a',name:'North'},{id:'b',name:'South'}];let branchId='b';
 const {BranchCard}=loadTypeScript('components/ui/branch-card.tsx',{'@/components/portal-branch-context':{usePortalBranch:()=>({branchId,branches})}});
 let html=renderToStaticMarkup(React.createElement(BranchCard,{range:{from:'2026-11-01',to:'2026-11-25',controls:React.createElement('input',{type:'date',name:'from'})}}));
 assert.match(html,/<h2[^>]*>South<\/h2>/);assert.match(html,/Nov 1, 2026/);assert.match(html,/Nov 25, 2026/);assert.match(html,/<details/);assert.doesNotMatch(html,/<select/);
 assert.ok(html.indexOf('South')<html.indexOf('Nov 1, 2026'),'branch precedes date controls in reading order');
 branchId=null;html=renderToStaticMarkup(React.createElement(BranchCard));assert.match(html,/>All branches<\/h2>/);assert.doesNotMatch(html,/<details/);
 html=renderToStaticMarkup(React.createElement(BranchCard,{branches:[]}));assert.match(html,/No branch access/);
});

test('service range applies inclusively to both table rows and summary cards, and rejects reversed dates',()=>{
 const h=clientHooks('app/portal/services/ServicesTable.tsx',{'./ServiceLifecycleActions':{__esModule:true,default:()=>null}});
 const services=['2026-10-31','2026-11-01','2026-11-25','2026-11-26'].map((serviceDate,index)=>({id:String(index),name:`Service ${index}`,serviceDate,startTime:'09:00',churchBranchId:'a',serviceType:'worship',status:'scheduled',branch:{id:'a',name:'North'}}));
 const props={services,branches:[{id:'a',name:'North'}],serviceTypes:[],serviceTypeNames:{},canEdit:false};
 let tree=h.render(props);
 const card=()=>findElement(tree,e=>e.type.name==='BranchCard');
 const input=label=>findElement(card().props.range.controls,e=>e.type.name==='FormField'&&e.props.label===label).props.children;
 input('From').props.onChange({target:{value:'2026-11-01'}});tree=h.render(props);
 input('To').props.onChange({target:{value:'2026-11-25'}});tree=h.render(props);
 assert.equal(findElement(tree,e=>e.props.label==='Visible Services').props.value,4,'draft does not filter records');
 card().props.range.controls.props.onSubmit({preventDefault(){}});tree=h.render(props);
 assert.equal(findElement(tree,e=>e.props.label==='Visible Services').props.value,2);
 assert.equal(React.Children.toArray(findElement(tree,e=>e.type.displayName==='TableBody').props.children).length,2);
 assert.equal(card().props.range.from,'2026-11-01');assert.equal(card().props.range.to,'2026-11-25');
 input('From').props.onChange({target:{value:'2026-12-01'}});tree=h.render(props);card().props.range.controls.props.onSubmit({preventDefault(){}});tree=h.render(props);
 assert.equal(findElement(tree,e=>e.props.label==='Visible Services').props.value,2);assert.ok(findElement(card().props.range.controls,e=>e.type.name==='FeedbackMessage'));
 findElement(tree,e=>e.type.name==='ClearFiltersButton').props.onClick();tree=h.render(props);assert.equal(findElement(tree,e=>e.props.label==='Visible Services').props.value,4);
});
