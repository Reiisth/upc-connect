/* eslint-disable @typescript-eslint/no-require-imports */
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {loadTypeScript}=require('./helpers/load-typescript.cjs');
const {analyticsFixture, validInsight, serverOnly, id}=require('./helpers/ai-harness.cjs');
function fixture(){
 const input=loadTypeScript('lib/ai/input.ts',serverOnly).buildDecisionSupportInput(analyticsFixture(),'all_accessible_branches');
 const validated=loadTypeScript('lib/ai/validate-response.ts',serverOnly).validateDecisionSupportResponse(JSON.stringify(validInsight()),input);
 return {ok:true,insight:validated.insight,evidence:validated.evidence.map(e=>({...e,label:e.path,format:'number'})),advisory:true,model:'fixture',promptVersion:'1',generatedAt:'2026-10-29T09:00:00Z',reportingContext:input.reportingContext,branchLabels:[{label:'branch_1',displayName:'North'},{label:'branch_2',displayName:'South'}]};
}
function harness(){
 let actor='owner',scope=[id(1),id(2)],denied=false;const rows=[],calls=[];
 class Query {
  constructor(){this.filters=[];this.start=0;this.end=Infinity;this.mode='read';}
  select(columns){this.columns=columns;return this;} insert(row){this.payload=row;this.mode='insert';return this;}
  eq(k,v){this.filters.push(r=>r[k]===v);return this;}
  containedBy(k,v){this.filters.push(r=>r[k].every(x=>v.includes(x)));return this;}
  order(){return this;}range(start,end){this.start=start;this.end=end;calls.push({start,end});return this;}
  single(){return this.finish(true);}maybeSingle(){return this.finish(true);}
  finish(single=false){if(this.mode==='insert'){const row={...this.payload,id:id(100+rows.length),created_at:'2026-10-29T09:00:00Z'};rows.push(row);return Promise.resolve({data:{id:row.id},error:null});}const all=rows.filter(r=>this.filters.every(f=>f(r)));return Promise.resolve({data:single?all[0]??null:all.slice(this.start,this.end+1).map(row=>this.columns?.includes('reporting_context:')?{id:row.id,created_at:row.created_at,reporting_context:row.result.reportingContext,branch_labels:row.result.branchLabels}:row),count:all.length,error:null});}
  then(resolve,reject){return this.finish().then(resolve,reject);}
 }
 const api=loadTypeScript('lib/ai/report-documents.ts',{'server-only':{},'@/lib/permissions-server':{requirePermission:async key=>{assert.equal(key,'reports.view');if(denied)throw Error('denied');return{user:{id:actor}};}},'@/lib/analytics/server':{getAnalyticsBranchOptions:async()=>scope.map((x,i)=>({id:x,name:i?'South':'North'}))},'@/lib/supabase/admin':{createAdminClient:()=>({from:()=>new Query()})}});
 return{api,rows,calls,setActor:v=>actor=v,setScope:v=>scope=v,deny:()=>denied=true};
}
const filters={range:{preset:'custom',from:'2026-10-01',to:'2026-10-29'},grouping:'week'};
test('research qualification survives saving, reopening and printable export', async()=>{
 const h=harness(),result=fixture();
 const qualification=loadTypeScript('lib/ai/follow-up-research-context.ts',serverOnly).FOLLOW_UP_RESEARCH_QUALIFICATION;
 const key=await h.api.saveReportDocument(result,filters);
 const stored=await h.api.getReportDocument(key);
 assert.equal(stored.result.insight.limitations[0],qualification);
 assert.deepEqual(stored.result.insight,result.insight);
 const html=loadTypeScript('lib/ai/report-document-html.ts',serverOnly).renderReportDocument(stored.result);
 assert.match(html,/are hypothetical, not verified church activities/);
 assert.match(html,/based on actual attendance records/);
 assert.match(html,/Recorded activity may include hypothetical research activity; provenance is not separated/);
});
test('saved reports require owner and every stored branch; list pages contain exactly five rows',async()=>{
 const h=harness();for(let i=0;i<7;i++)await h.api.saveReportDocument(fixture(),filters);
 const first=await h.api.listReportDocuments(1),second=await h.api.listReportDocuments(2);
 assert.equal(first.rows.length,5);assert.equal(second.rows.length,2);assert.equal(first.total,7);assert.match(first.rows[0].title,/All branches/);assert.match(first.rows[0].title,/Sep 30, 2026/);assert.deepEqual(Object.keys(first.rows[0]).sort(),['created_at','id','title']);assert.deepEqual(h.calls,[{start:0,end:4},{start:5,end:9}]);
 const key=h.rows[0].id;assert.ok(await h.api.getReportDocument(key));
 h.setActor('other');assert.equal((await h.api.listReportDocuments(1)).total,0);assert.equal(await h.api.getReportDocument(key),null);
 h.setActor('owner');h.setScope([id(1)]);assert.equal(await h.api.getReportDocument(key),null);assert.equal((await h.api.listReportDocuments(1)).total,0);
 h.deny();await assert.rejects(h.api.getReportDocument(key),/denied/);
});
test('invalid page and mismatched generation scope cannot write or expose stored documents',async()=>{
 const h=harness();await assert.rejects(h.api.listReportDocuments(0),/Invalid/);h.setScope([id(1)]);
 await assert.rejects(h.api.saveReportDocument(fixture(),filters),/scope changed/);assert.equal(h.rows.length,0);
});
test('download document includes context/evidence/advisory and escapes model markup',()=>{
 const result=fixture();result.insight.executiveSummary='<script>alert("bad")</script>';
 const html=loadTypeScript('lib/ai/report-document-html.ts',serverOnly).renderReportDocument(result);
 for(const text of ['Executive Summary','Insights','Recommendations','Limitations','Print / Save as PDF','North, South','Asia/Manila','@media print'])assert.ok(html.includes(text),text);
 assert.ok(!html.includes('<script>'));assert.ok(html.includes('&lt;script&gt;'));
});
test('generation saves only successful validated results and reports storage failure explicitly',async()=>{
 let saved=0;const stubs={'next/navigation':{unstable_rethrow(){}},'@/lib/ai/server':{generateDecisionSupportInsights:async()=>fixture()},'@/lib/ai/report-documents':{saveReportDocument:async()=>{saved++;return id(90);}}};
 let action=loadTypeScript('app/portal/reports/actions.ts',stubs);
 assert.equal((await action.generateReportInsights(filters)).documentId,id(90));assert.equal(saved,1);
 stubs['@/lib/ai/report-documents'].saveReportDocument=async()=>{throw Error('PRIVATE_DB_ERROR');};action=loadTypeScript('app/portal/reports/actions.ts',stubs);const result=await action.generateReportInsights(filters);assert.equal(result.ok,true);assert.ok(result.documentWarning);assert.ok(!JSON.stringify(result).includes('PRIVATE_DB_ERROR'));
 stubs['@/lib/ai/server'].generateDecisionSupportInsights=async()=>({ok:false,error:{code:'INVALID_RESPONSE',message:'Invalid'}});action=loadTypeScript('app/portal/reports/actions.ts',stubs);assert.equal((await action.generateReportInsights(filters)).ok,false);
});

test('report figures use exact currency, grouped counts, percentages and protected dates/identifiers',()=>{
 const {formatDocumentProse}=loadTypeScript('lib/ai/report-document-html.ts',serverOnly);
 const html=formatDocumentProse('PHP 311355.00 from 11588 check-ins; 12.345% on 2026-10-01. Reference ID-123. Also 9999999999999999999900.01 PHP.');
 assert.ok(html.includes('<strong class="figure">₱311,355.00</strong>'));
 assert.ok(html.includes('<strong class="figure">11,588</strong>'));
 assert.ok(html.includes('<strong class="figure">12.3%</strong>'));
 assert.ok(html.includes('Oct 1, 2026'));
 assert.ok(html.includes('Reference ID-123.'));
 assert.ok(html.includes('₱9,999,999,999,999,999,999,900.01'));
 assert.ok(!formatDocumentProse('<img src=x onerror="alert(1000)">').includes('<img'));
});

test('report highlights only stored evidence and uses colored rating-only labels',()=>{
 const result=fixture();
 result.evidence.push({path:'contributions.totalAmount',value:'311355.00',label:'Total contributions',format:'money'});
 result.insight.keyFindings[0].severity='important';
 const before=JSON.stringify(result);
 const html=loadTypeScript('lib/ai/report-document-html.ts',serverOnly).renderReportDocument(result);
 assert.ok(html.includes('aria-label="Highlighted report figures"'));
 assert.ok(html.includes('₱311,355.00'));
 assert.ok(html.includes('<span class="rating red">Important</span>'));
 assert.ok(html.includes('<span class="rating amber">Medium</span>'));
 assert.ok(!html.includes('Severity:'));
 assert.ok(!html.includes('Priority:'));
 assert.ok(html.includes('Supporting figures'));
 assert.ok(html.includes('print-color-adjust:exact'));
 assert.equal(JSON.stringify(result),before);
});

test('report uses larger readable text on screen and in print, including evidence and ratings',()=>{
 const html=loadTypeScript('lib/ai/report-document-html.ts',serverOnly).renderReportDocument(fixture());
 for(const rule of ['font-size:16px;line-height:1.7', '.summary{font-size:18px', '.rating{font-size:16px',
  '.evidence dl div{font-size:16px', 'font-size:12pt;line-height:1.65', '.summary{font-size:13pt}', '.rationale,.limitations{font-size:12pt}']) assert.ok(html.includes(rule),rule);
});


test('saved and opened report titles contain only branch and range, including older saved summaries',async()=>{
 const h=harness();const result=fixture();await h.api.saveReportDocument(result,filters);
 h.rows[0].description='Legacy prose that should never appear in the report list';
 const rows=(await h.api.listReportDocuments(1)).rows;assert.doesNotMatch(rows[0].title,/Legacy|Executive|AI Decision/);
 const {reportDocumentTitle}=loadTypeScript('app/portal/reports/report-title.ts');
 result.branchLabels=[{label:'branch_1',displayName:'North & Central'}];
 const title=reportDocumentTitle(result);assert.match(title,/North & Central/);assert.match(title,/Sep 30, 2026/);assert.match(title,/Oct 29, 2026/);
 const html=loadTypeScript('lib/ai/report-document-html.ts',serverOnly).renderReportDocument(result);
 assert.match(html,/<h1>North &amp; Central/);assert.doesNotMatch(html,/<h1>AI Decision Support Report/);assert.match(html,/Print \/ Save as PDF/);
});


test('printable reports clearly mark insight and recommendation cards without rewriting saved content',()=>{
 const result=fixture(),before=JSON.stringify(result);
 const html=loadTypeScript('lib/ai/report-document-html.ts',serverOnly).renderReportDocument(result);
 assert.match(html,/<h2>Insights<\/h2>/);assert.match(html,/<article class="insight-card"><p class="kind-label">Insight<\/p>/);
 assert.match(html,/<h2>Recommendations<\/h2>/);assert.match(html,/<article class="recommendation-card"><p class="kind-label">Recommendation<\/p>/);
 assert.match(html,/<strong>Why this action:<\/strong>/);assert.equal(JSON.stringify(result),before);
});


test('saved report titles sort across pagination using factual metadata and validate sort inputs',async()=>{
 const h=harness();
 for(let i=0;i<7;i++){const result=fixture();result.reportingContext.dateRange.from=`2026-10-0${[7,5,4,3,2,1,6][i]}T00:00:00+08:00`;await h.api.saveReportDocument(result,filters);}
 const first=await h.api.listReportDocuments(1,{column:0,direction:'asc'}),second=await h.api.listReportDocuments(2,{column:0,direction:'asc'});
 const titles=[...first.rows,...second.rows].map(row=>row.title);
 assert.deepEqual(titles,[...titles].sort((a,b)=>a.localeCompare(b,'en',{numeric:true,sensitivity:'base'})));assert.equal(first.rows.length,5);assert.equal(second.rows.length,2);
 await assert.rejects(h.api.listReportDocuments(1,{column:9,direction:'asc'}),/Invalid document sort/);
});
