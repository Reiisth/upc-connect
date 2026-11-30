/* eslint-disable @typescript-eslint/no-require-imports -- DOM and exact-number animation regressions. */
const test=require('node:test'),assert=require('node:assert/strict');
const {JSDOM}=require('jsdom');
const dom=new JSDOM('<!doctype html><html><body></body></html>',{url:'http://localhost'}),win=dom.window;
for(const key of ['window','document','HTMLElement','Event','navigator'])Object.defineProperty(globalThis,key,{configurable:true,value:key==='window'?win:win[key]});
globalThis.getComputedStyle=win.getComputedStyle.bind(win);
globalThis.IS_REACT_ACT_ENVIRONMENT=true;
const frames=new Map(),listeners=new Set();let serial=0,reduced=false;
win.requestAnimationFrame=callback=>{frames.set(++serial,callback);return serial;};
win.cancelAnimationFrame=id=>frames.delete(id);
win.matchMedia=()=>({get matches(){return reduced;},addEventListener:(_event,callback)=>listeners.add(callback),removeEventListener:(_event,callback)=>listeners.delete(callback)});
const React=require('react'),{act}=React,{createRoot}=require('react-dom/client'),{renderToStaticMarkup}=require('react-dom/server');
const {loadTypeScript}=require('./helpers/load-typescript.cjs');
const {AnimatedNumber,interpolateMetric}=loadTypeScript('components/ui/animated-number.tsx',{}, {window:win});
const {AnimatedDisclosure}=loadTypeScript('components/ui/animated-disclosure.tsx');
const ComparisonTicker=loadTypeScript('app/portal/reports/ReportComparisonTicker.tsx',{}, {window:win}).default;
const {Sparkline}=loadTypeScript('components/ui/sparkline.tsx',{'./use-chart-scale':{useChartScale:()=>({max:100})}}, {window:win,document:win.document});
async function mount(component){const host=document.createElement('div');document.body.append(host);const root=createRoot(host);await act(async()=>root.render(component));return {host,async close(){await act(async()=>root.unmount());host.remove();}};}
function chartCanvas(props){return React.createElement('canvas',{ref:canvas=>{if(!canvas)return;canvas.getBoundingClientRect=()=>({left:100,top:100,right:700,bottom:300,width:600,height:200});props.ref?.({canvas,width:600,height:200,chartArea:{left:0,top:0,right:600,bottom:200},scales:{x:{getPixelForValue:index=>40+index*100}},getDatasetMeta:()=>({data:Array.from({length:10},(_,index)=>({getCenterPoint:()=>({x:40+index*100,y:40+index*30})}))})});}});}
async function frame(now){await act(async()=>{const callbacks=[...frames.values()];frames.clear();callbacks.forEach(callback=>callback(now));});}

test('comparison ticker percentages count up while retaining their final accessible comparison',async()=>{
 reduced=false;
 const ui=await mount(React.createElement(ComparisonTicker,{comparison:{current:20,previous:10}}));
 try{
  assert.match(ui.host.textContent,/0%/);assert.match(ui.host.querySelector('p').getAttribute('aria-label'),/up 100%/);
  await frame(0);await frame(450);assert.doesNotMatch(ui.host.textContent,/100%/);
  await frame(900);assert.match(ui.host.textContent,/100%/);assert.equal(frames.size,0);
 }finally{await ui.close();}
});

test('sparkline tooltips expose exact period dates, counts and differences through keyboard and touch',async()=>{
 const ui=await mount(React.createElement(Sparkline,{values:[0,10,20],previousValues:[0,15,18],pointLabels:['Before Nov 1','As of Nov 8','As of Nov 15'],previousPointLabels:['Before Oct 1','As of Oct 8','As of Oct 15'],label:'Membership trend',scaleKey:'tooltip'}));
 try{
  const svg=ui.host.querySelector('svg');svg.getBoundingClientRect=()=>({left:0,width:320});
  await act(async()=>svg.focus());let tip=ui.host.querySelector('[role=tooltip]');
  assert.match(tip.textContent,/As of Nov 15/);assert.match(tip.textContent,/20 members/);assert.match(tip.textContent,/As of Oct 15/);assert.match(tip.textContent,/18 members/);assert.match(tip.textContent,/\+2 vs previous/);
  assert.ok(tip.querySelector('strong').className.includes('text-[#5D94E8]'));assert.ok(tip.querySelectorAll('strong')[1].className.includes('text-slate-500'));assert.ok(tip.lastElementChild.className.includes('text-emerald-700'));
  await act(async()=>svg.dispatchEvent(new win.KeyboardEvent('keydown',{key:'ArrowLeft',bubbles:true})));tip=ui.host.querySelector('[role=tooltip]');assert.match(tip.textContent,/As of Nov 8/);assert.match(tip.textContent,/10 members/);assert.match(tip.textContent,/-5 vs previous/);assert.ok(tip.lastElementChild.className.includes('text-red-700'));
  await act(async()=>svg.dispatchEvent(new win.KeyboardEvent('keydown',{key:'Escape',bubbles:true})));assert.equal(ui.host.querySelector('[role=tooltip]'),null);
  await act(async()=>svg.dispatchEvent(new win.MouseEvent('pointerdown',{clientX:160,bubbles:true})));assert.match(ui.host.querySelector('[role=tooltip]').textContent,/As of Nov 8/);
  await act(async()=>document.body.dispatchEvent(new win.Event('pointerdown',{bubbles:true})));assert.equal(ui.host.querySelector('[role=tooltip]'),null);
 }finally{await ui.close();}
});

test('count interpolation preserves decimals, signs and exact large currency totals',()=>{
 assert.equal(interpolateMetric('₱9,007,199,254,740,999.99',0.5),'₱4,503,599,627,370,499.99');
 assert.equal(interpolateMetric('₱9,007,199,254,740,999.99',1),'₱9,007,199,254,740,999.99');
 assert.equal(interpolateMetric('-12.50%',0.5),'-6.25%');
 assert.equal(interpolateMetric('Unavailable',0),'Unavailable');
 assert.equal(interpolateMetric('1,234',0),'0');
 assert.equal(interpolateMetric('\u20b11.289M',0.5),'\u20b10.644M');
 assert.match(renderToStaticMarkup(React.createElement(AnimatedNumber,{as:'p',value:'1,234'})),/>1,234<\/p>/);
});

test('dashboard money shortens to fit and restores full precision after resize',async()=>{
 let resize;
 class ResizeObserver{constructor(update){resize=update;}observe(){}disconnect(){}}
 const MoneyMetric=loadTypeScript('app/portal/reports/ReportMoneyMetric.tsx',{}, {window:win,ResizeObserver}).default;
 const exact='\u20b11,289,000.00';
 reduced=true;
 const ui=await mount(React.createElement(MoneyMetric,{value:exact}));
 try{
  const metric=ui.host.querySelector('p'), visible=metric.children[1], samples=metric.children[2];
  let width=170;
  metric.getBoundingClientRect=()=>({width});
  for(const sample of samples.children) sample.getBoundingClientRect=()=>({width:sample.textContent.length*10});
  await act(async()=>resize());assert.equal(visible.textContent,exact);
  width=75;
  await act(async()=>resize());assert.equal(visible.textContent,'\u20b11.289M');
  assert.equal(metric.title,exact);assert.equal(metric.querySelector('.sr-only').textContent,exact);
  width=170;
  await act(async()=>resize());assert.equal(visible.textContent,exact);
 }finally{await ui.close();reduced=false;}
});

test('mounted metrics count up, end exactly, and cancel their animation on unmount',async()=>{
 reduced=false;
 const ui=await mount(React.createElement(AnimatedNumber,{value:'₱9,007,199,254,740,999.99'}));
 try{
  assert.equal(ui.host.textContent,'₱0.00');await frame(0);await frame(450);
  assert.notEqual(ui.host.textContent,'₱0.00');assert.notEqual(ui.host.textContent,'₱9,007,199,254,740,999.99');
  await frame(900);assert.equal(ui.host.textContent,'₱9,007,199,254,740,999.99');assert.equal(frames.size,0);
 }finally{await ui.close();}
 const pending=await mount(React.createElement(AnimatedNumber,{value:'100'}));assert.equal(frames.size,1);await pending.close();assert.equal(frames.size,0);
});

test('reduced motion shows final metrics immediately and stops motion when changed mid-animation',async()=>{
 reduced=true;const ui=await mount(React.createElement(AnimatedNumber,{value:'100'}));
 try{assert.equal(ui.host.textContent,'100');assert.equal(frames.size,0);}finally{await ui.close();}
 reduced=false;const running=await mount(React.createElement(AnimatedNumber,{value:'250'}));
 try{
  assert.equal(frames.size,1);reduced=true;await act(async()=>listeners.forEach(callback=>callback()));
  assert.equal(running.host.textContent,'250');assert.equal(frames.size,0);
 }finally{await running.close();reduced=false;}
});

test('service disclosure expands and retreats while keeping closed content out of focus and accessibility trees',async()=>{
 const ui=await mount(React.createElement(AnimatedDisclosure,{trigger:'2 ONGOING SERVICES'},React.createElement('a',{href:'#service'},'Sunday worship')));
 try{
  const button=ui.host.querySelector('button'),panel=document.getElementById(button.getAttribute('aria-controls'));
  assert.equal(button.getAttribute('aria-expanded'),'false');assert.equal(panel.getAttribute('aria-hidden'),'true');assert.ok(panel.hasAttribute('inert'));
  await act(async()=>button.click());assert.equal(button.getAttribute('aria-expanded'),'true');assert.equal(panel.getAttribute('aria-hidden'),'false');assert.ok(!panel.hasAttribute('inert'));assert.match(panel.className,/grid-rows-\[1fr\]/);
  await act(async()=>button.click());assert.equal(button.getAttribute('aria-expanded'),'false');assert.match(panel.className,/grid-rows-\[0fr\]/);assert.ok(panel.hasAttribute('inert'));assert.match(panel.className,/transition-/);
 }finally{await ui.close();}
});


test('membership chart tooltips support pointer, keyboard, zero values, gaps and dismissal',async()=>{
 let captured;
 const Chart=loadTypeScript('app/portal/reports/ReportChart.tsx',{
  '@/components/ui/use-chart-scale':{useChartScale:()=>({max:100,fit(){}}),useChartReducedMotion:()=>true},
  'react-chartjs-2':{Line:props=>{captured=props;return chartCanvas(props);},Doughnut:props=>{captured=props;return chartCanvas(props);}},
 },{window:win,document:win.document}).default;
 const ui=await mount(React.createElement(Chart,{title:'Statuses',appearance:'sparkline',kind:'line',showZeroData:true,labels:['Nov 17','Nov 18','Nov 19'],series:[{label:'Active',values:[null,10,15]},{label:'Inactive',values:[null,5,0],color:'#94A3B8'}],emptyMessage:'None'}));
 try{
  const chart=ui.host.querySelector('[aria-label^="Statuses."]');await act(async()=>chart.focus());
  let tip=document.body.querySelector('[data-chart-tooltip]');assert.match(tip.textContent,/Nov 19/);assert.match(tip.textContent,/15/);assert.match(tip.textContent,/Previous point/);assert.match(tip.textContent,/\+5 vs previous point/);assert.match(tip.textContent,/-5 vs previous point/);
  assert.ok(tip.querySelector('.text-emerald-700'));assert.ok(tip.querySelector('.text-red-700'));assert.ok(tip.className.includes('bg-white'));
  assert.equal(tip.parentElement,document.body);assert.ok(tip.className.includes('fixed'));
  tip.getBoundingClientRect=()=>({width:256,height:180});
  await act(async()=>captured.options.plugins.tooltip.external({tooltip:{opacity:1,dataPoints:[{dataIndex:0,datasetIndex:0}]}}));
  const firstLeft=tip.style.left,firstTop=tip.style.top;
  await act(async()=>chart.dispatchEvent(new win.MouseEvent('pointermove',{clientX:250,clientY:190,bubbles:true})));
  assert.equal(tip.style.left,firstLeft);assert.equal(tip.style.top,firstTop,'Free cursor movement must not reposition the tooltip');
  await act(async()=>captured.options.plugins.tooltip.external({tooltip:{opacity:1,dataPoints:[{dataIndex:1,datasetIndex:0}]}}));
  assert.notEqual(tip.style.left,firstLeft);assert.equal(tip.style.top,firstTop);

  await act(async()=>chart.dispatchEvent(new win.KeyboardEvent('keydown',{key:'Home',bubbles:true})));tip=document.body.querySelector('[data-chart-tooltip]');assert.match(tip.textContent,/Nov 17/);assert.match(tip.textContent,/Unavailable/);assert.doesNotMatch(tip.textContent,/vs previous point/);
  await act(async()=>chart.dispatchEvent(new win.KeyboardEvent('keydown',{key:'Escape',bubbles:true})));assert.equal(document.body.querySelector('[data-chart-tooltip]'),null);
  await act(async()=>captured.options.plugins.tooltip.external({tooltip:{opacity:1,dataPoints:[{dataIndex:1}]}}));assert.match(document.body.querySelector('[data-chart-tooltip]').textContent,/Nov 18/);
  await act(async()=>document.body.dispatchEvent(new win.Event('pointerdown',{bubbles:true})));assert.equal(document.body.querySelector('[data-chart-tooltip]'),null);
 }finally{await ui.close();}
 const donut=await mount(React.createElement(Chart,{title:'Distribution',appearance:'sparkline',kind:'doughnut',labels:['Active','Inactive'],series:[{label:'Members',values:[80,20]}],valueUnit:'members',centerValue:100,centerLabel:'Members',emptyMessage:'None'}));
 try{
  await act(async()=>donut.host.querySelector('[aria-label^="Distribution."]').focus());const tip=document.body.querySelector('[data-chart-tooltip]');assert.match(tip.textContent,/Inactive/);assert.match(tip.textContent,/20% of members/);
 }finally{await donut.close();}
});


test('bar tooltips target the hovered category and dataset for horizontal and vertical bars',async()=>{
 let captured;
 const Chart=loadTypeScript('app/portal/reports/ReportChart.tsx',{
  '@/components/ui/use-chart-scale':{useChartScale:()=>({max:100,fit(){}}),useChartReducedMotion:()=>true},
  'react-chartjs-2':{Bar:props=>{captured=props;return chartCanvas(props);}},
 },{window:win,document:win.document}).default;
 for(const horizontal of [false,true]){
  const ui=await mount(React.createElement(Chart,{title:'Service comparison',appearance:'sparkline',kind:'bar',horizontal,labels:['Sunday','Midweek'],series:[{label:'North',values:[10,30]},{label:'South',values:[20,40]}],emptyMessage:'None'}));
  try{
   assert.equal(captured.options.interaction.mode,'nearest');assert.equal(captured.options.interaction.intersect,true);assert.equal(captured.options.interaction.axis,'xy');
   await act(async()=>captured.options.plugins.tooltip.external({tooltip:{opacity:1,dataPoints:[{dataIndex:1,datasetIndex:1}]}}));
   let tip=document.body.querySelector('[data-chart-tooltip]');assert.match(tip.textContent,/Midweek/);assert.match(tip.textContent,/South/);assert.match(tip.textContent,/40/);assert.doesNotMatch(tip.textContent,/North|Sunday|30/);
   const chart=ui.host.querySelector('[aria-label^="Service comparison."]');
   await act(async()=>chart.dispatchEvent(new win.KeyboardEvent('keydown',{key:'ArrowUp',bubbles:true})));
   tip=document.body.querySelector('[data-chart-tooltip]');assert.match(tip.textContent,/North/);assert.match(tip.textContent,/30/);assert.doesNotMatch(tip.textContent,/South/);
  }finally{await ui.close();}
 }
});


test('service-type checkbox switches totals to averages per completed service and back',async()=>{
 let chart;
 const ServiceChart=loadTypeScript('app/portal/reports/ServiceTypeAttendanceChart.tsx',{
  './ReportChart':{__esModule:true,default:props=>{chart=props;return React.createElement('div',null,props.headerActions);}},
 }).default;
 const ui=await mount(React.createElement(ServiceChart,{types:[{label:'Sunday Worship',attendance:80,completedServices:4},{label:'Midweek',attendance:51,completedServices:2},{label:'No services',attendance:0,completedServices:0}]}));
 try{
  const checkbox=ui.host.querySelector('[role=checkbox]');assert.ok(checkbox);assert.match(ui.host.textContent,/Average per service/);
  assert.equal(chart.series[0].label,'Physical Check-ins');assert.deepEqual(Array.from(chart.series[0].values),[80,51,0]);
  await act(async()=>checkbox.click());assert.equal(checkbox.getAttribute('aria-checked'),'true');assert.equal(chart.series[0].label,'Average attendees per service');assert.deepEqual(Array.from(chart.series[0].values),[20,25.5,null]);
  await act(async()=>checkbox.click());assert.equal(checkbox.getAttribute('aria-checked'),'false');assert.deepEqual(Array.from(chart.series[0].values),[80,51,0]);
 }finally{await ui.close();}
});


test('migration movement series use the common legend and recover from all-off',async()=>{
 let chart;
 const Component=loadTypeScript('app/portal/reports/MigrationMovementChart.tsx',{
  '@/components/ui/use-chart-scale':{useChartScale:()=>({max:100,fit(){}}),useChartReducedMotion:()=>true},
  'react-chartjs-2':{Line:props=>{chart=props;return React.createElement('canvas');}},
 },{window:win,document:win.document}).default;
 const ui=await mount(React.createElement(Component,{trend:[{periodStart:'2026-11-16',incoming:3,outgoing:2,departures:1,returns:4}]}));
 try{
  const buttons=[...ui.host.querySelectorAll('[aria-pressed]')];assert.equal(buttons.length,4);assert.equal(chart.data.datasets.length,4);
  await act(async()=>buttons[0].click());assert.equal(chart.data.datasets[0].hidden,true);assert.deepEqual(Array.from(chart.data.datasets[2].data),[1]);
  await act(async()=>{buttons[1].click();buttons[2].click();buttons[3].click();});assert.match(ui.host.textContent,/Select data in the legend/);assert.equal(ui.host.querySelectorAll('[aria-pressed]').length,4);
  await act(async()=>buttons[3].click());assert.equal(chart.data.datasets[3].hidden,false);assert.deepEqual(Array.from(chart.data.datasets[3].data),[4]);
 }finally{await ui.close();}
});

test('movement trend branch selector preserves filters and ignores stale responses',async()=>{
 let chart;const requests=[];
 const MovementChart=loadTypeScript('app/portal/reports/MigrationMovementChart.tsx',{
  './ReportChart':{__esModule:true,default:props=>{chart=props;return React.createElement('div',null,props.headerActions);}},
  '@/components/ui/select':{Select:props=>React.createElement('select',props)},
  './migration-trend-actions':{loadMigrationTrend:request=>new Promise(resolve=>requests.push({request,resolve}))},
 }).default;
 const point=value=>[{periodStart:'2026-11-16',incoming:value,outgoing:2,departures:1,returns:0}];
 const props={trend:point(10),branches:[{id:'a',name:'North'},{id:'b',name:'South'}],range:{from:'2026-11-01',to:'2026-11-20',timeZone:'Asia/Manila'},grouping:'month'};
 const ui=await mount(React.createElement(MovementChart,props));
 try{
  const select=ui.host.querySelector('select');assert.ok(select);assert.equal(select.options.length,3);assert.equal(chart.series[0].values[0],10);
  await act(async()=>{select.value='a';select.dispatchEvent(new win.Event('change',{bubbles:true}));});assert.equal(chart.series[0].values.length,0);assert.match(chart.emptyMessage,/Loading/);
  assert.deepEqual(JSON.parse(JSON.stringify(requests[0].request)),{branchId:'a',range:{preset:'custom',from:'2026-11-01',to:'2026-11-20'},grouping:'month'});
  await act(async()=>{select.value='b';select.dispatchEvent(new win.Event('change',{bubbles:true}));});
  await act(async()=>requests[1].resolve({ok:true,trend:point(7)}));assert.equal(chart.series[0].values[0],7);
  await act(async()=>requests[0].resolve({ok:true,trend:point(99)}));assert.equal(chart.series[0].values[0],7);
  await act(async()=>{select.value='';select.dispatchEvent(new win.Event('change',{bubbles:true}));});assert.equal(chart.series[0].values[0],10);
  await act(async()=>{select.value='a';select.dispatchEvent(new win.Event('change',{bubbles:true}));});
  await act(async()=>requests[2].resolve({ok:false,error:'Unable to load movements'}));assert.match(chart.emptyMessage,/Unable to load/);assert.equal(chart.series[0].values.length,0);assert.match(ui.host.textContent,/Try again/);
 }finally{await ui.close();}
 const single=await mount(React.createElement(MovementChart,{...props,branches:[props.branches[0]]}));try{assert.equal(single.host.querySelector('select'),null);}finally{await single.close();}
});


test('scoped analytics charts switch authorized aggregates and delegate toggles to the shared legend',async()=>{
 let chart;
 const ScopedChart=loadTypeScript('app/portal/reports/ScopedReportChart.tsx',{
  './ReportChart':{__esModule:true,default:props=>{chart=props;return React.createElement('div',null,props.headerActions);}},
  '@/components/ui/select':{Select:props=>React.createElement('select',props)},
 }).default;
 const props={title:'Baptisms',kind:'line',allowSeriesSelection:true,labels:['Nov 1'],series:[{label:'Water',values:[10]},{label:'Holy Ghost',values:[20]}],emptyMessage:'None',branches:[
  {id:'a',name:'North',labels:['Nov 2'],series:[{label:'Water',values:[3]},{label:'Holy Ghost',values:[4]}]},
  {id:'b',name:'South',labels:['Nov 3'],series:[{label:'Water',values:[7]},{label:'Holy Ghost',values:[16]}]},
 ]};
 const ui=await mount(React.createElement(ScopedChart,props));
 try{
  const select=ui.host.querySelector('select');assert.equal(chart.series[0].values[0],10);
  await act(async()=>{select.value='a';select.dispatchEvent(new win.Event('change',{bubbles:true}));});assert.equal(chart.series[0].values[0],3);assert.equal(chart.labels[0],'Nov 2');
  assert.notEqual(chart.showLegend,false);assert.equal(ui.host.querySelectorAll('[role=checkbox]').length,0);
  await act(async()=>{select.value='';select.dispatchEvent(new win.Event('change',{bubbles:true}));});assert.equal(chart.series[0].values[0],10);
 }finally{await ui.close();}
 const money=await mount(React.createElement(ScopedChart,{title:'Contributions',money:true,labels:['Nov 1'],series:[{label:'Contributions',values:['99999999999900.01']}],branches:[{id:'a',name:'North',labels:['Nov 2'],series:[{label:'Contributions',values:['99999999999900.02']}]},{id:'b',name:'Closed',labels:[],series:[{label:'Contributions',values:[]}],unavailable:true}],emptyMessage:'None'}));
 try{
  const select=money.host.querySelector('select');await act(async()=>{select.value='a';select.dispatchEvent(new win.Event('change',{bubbles:true}));});assert.equal(chart.series[0].values[0],'99999999999900.02');
  await act(async()=>{select.value='b';select.dispatchEvent(new win.Event('change',{bubbles:true}));});assert.match(chart.emptyMessage,/unavailable for this branch/);
 }finally{await money.close();}
});


test('saved reports open from title links, omit actions and downloads, and paginate at five rows',async()=>{
 const pages=[];
 const ReportList=loadTypeScript('app/portal/reports/SavedReportDocuments.tsx',{
  './actions':{getSavedReportDocuments:async page=>{pages.push(page);return {ok:true,total:7,rows:Array.from({length:page===1?5:2},(_,i)=>({id:`report-${page}-${i}`,created_at:'2026-10-29T09:00:00Z',title:`North ${page}-${i} - Oct 1, 2026 to Oct 29, 2026`}))};}},
 },{window:win,document:win.document,Event:win.Event}).default;
 const ui=await mount(React.createElement(ReportList,{refreshKey:'first'}));
 try{
  let rows=[...ui.host.querySelectorAll('tbody tr[data-desktop-record]')];assert.equal(rows.length,5);assert.equal(ui.host.querySelectorAll('thead th').length,2);
  const link=rows[0].querySelector('a');assert.equal(link.getAttribute('href'),'/api/reports/documents/report-1-0');assert.equal(link.getAttribute('target'),'_blank');assert.match(link.textContent,/North/);
  assert.doesNotMatch(ui.host.textContent,/Download|Open \/ Print|Actions|newest first/);
  const next=[...ui.host.querySelectorAll('button')].find(button=>button.textContent==='Next');await act(async()=>next.click());
  rows=[...ui.host.querySelectorAll('tbody tr[data-desktop-record]')];assert.equal(rows.length,2);assert.deepEqual(pages,[1,2]);assert.match(ui.host.textContent,/Showing 6-7 of 7/);
 }finally{await ui.close();}
});
