const test=require('node:test'),assert=require('node:assert/strict'),{renderToStaticMarkup}=require('react-dom/server');
const{loadTypeScript}=require('./helpers/load-typescript.cjs'),{clientHooks,findElement}=require('./helpers/client-hooks.cjs');
test('chart tooltip moves on one axis and remains inside the viewport',()=>{
 const{chartTooltipPosition:p}=loadTypeScript('lib/chart-tooltip-position.ts');
 const a=p({x:100,y:80,axis:'x'},250,120,1000,800),b=p({x:220,y:80,axis:'x'},250,120,1000,800);assert.equal(a.top,b.top);assert.notEqual(a.left,b.left);
 const c=p({x:100,y:150,axis:'y'},250,120,1000,800),d=p({x:100,y:250,axis:'y'},250,120,1000,800);assert.equal(c.left,d.left);assert.notEqual(c.top,d.top);
 const edge=p({x:990,y:790,axis:'x'},250,120,1000,800);assert(edge.left>=8&&edge.left+250<=992&&edge.top+120<=792);
});
test('keyboard navigation skips categories hidden through the shared legend',()=>{
 const h=clientHooks('app/portal/reports/ReportChart.tsx',{'@/components/ui/use-chart-scale':{useChartScale:()=>({max:10,fit(){}}),useChartReducedMotion:()=>true}});
 const props={title:'Status',labels:['Active','Inactive','Archived'],series:[{label:'Members',values:[3,2,1]}],kind:'doughnut',emptyMessage:'Empty'};
 let tree=h.render(props);
 findElement(tree,e=>e.props?.label==='Status data visibility').props.onToggle('category:1:Inactive');tree=h.render(props);
 const plot=()=>findElement(tree,e=>typeof e.props?.onKeyDown==='function');
 plot().props.onFocus();tree=h.render(props);
 const title=()=>findElement(tree,e=>typeof e.props?.id==='string'&&e.props.id.endsWith('-tooltip')).props.children[0].props.children;
 assert.equal(title(),'Archived');
 plot().props.onKeyDown({key:'Home',preventDefault(){}});tree=h.render(props);assert.equal(title(),'Active');
 plot().props.onKeyDown({key:'ArrowRight',preventDefault(){}});tree=h.render(props);assert.equal(title(),'Archived');
});
test('legends consistently render color, label and selected toggle; hiding does not mutate source data',()=>{
 const{ChartLegend}=loadTypeScript('components/ui/chart-legend.tsx');let key;
 const tree=ChartLegend({label:'Data visibility',items:[
   {key:'a',label:'Active',color:'#5D94E8',visible:true},
   {key:'b',label:'Inactive',color:'#6366B8',visible:false},
 ],onToggle:value=>{key=value;}});
 const html=renderToStaticMarkup(tree);
 assert.match(html,/aria-pressed="true"/);
 assert.match(html,/background-color:#5D94E8/);
 assert.match(html,/Hide Active/);
 assert.match(html,/aria-pressed="false"/);
 assert.match(html,/background-color:#94A3B8/);
 assert.doesNotMatch(html,/line-through|background-color:#6366B8/);
 const toggle=findElement(tree,e=>e.props['aria-label']==='Hide Active');
 assert.equal(toggle.props.variant,'ghost');
 toggle.props.onClick();
 assert.equal(key,'a');
 const h=clientHooks('app/portal/reports/ReportChart.tsx',{'@/components/ui/use-chart-scale':{useChartScale:()=>({max:10,fit(){}}),useChartReducedMotion:()=>true}}),props={title:'Members',labels:['Nov'],series:[{label:'Active',values:[3]}],emptyMessage:'Empty',kind:'line'};
 let chart=h.render(props);const legend=findElement(chart,e=>e.type.name==='ChartLegend');legend.props.onToggle(legend.props.items[0].key);chart=h.render(props);assert.equal(findElement(chart,e=>e.type.name==='ChartLegend').props.items[0].visible,false);assert.deepEqual(props.series[0].values,[3]);findElement(chart,e=>e.type.name==='ChartLegend').props.onToggle(legend.props.items[0].key);assert.equal(findElement(h.render(props),e=>e.type.name==='ChartLegend').props.items[0].visible,true);
});
