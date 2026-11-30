const test=require('node:test'),assert=require('node:assert/strict'),ExcelJS=require('exceljs');
const {loadTypeScript}=require('./helpers/load-typescript.cjs');
test('export route accepts the original portal host behind a proxy and blocks cross-site requests',async()=>{
 let calls=0;
 const {POST}=loadTypeScript('app/api/administration/exports/route.ts',{
  '@/lib/data-exports/server':{makeDataExport:async()=>{calls++;return{bytes:Buffer.from('id\r\n1'),fileName:'records.csv',rows:1,format:'csv'};}},
 },{Request,Response,ReadableStream});
 const request=(origin,host='portal.example.test')=>{const form=new FormData();form.set('kind','members');form.set('format','csv');return new Request('http://0.0.0.0:3340/api/administration/exports',{method:'POST',headers:{origin,host},body:form});};
 const allowed=await POST(request('https://portal.example.test'));assert.equal(allowed.status,200);assert.match(allowed.headers.get('content-type'),/text\/csv/);assert.equal(await allowed.text(),'id\r\n1');assert.equal(calls,1);
 for(const origin of ['https://outside.example.test','null','not a URL']){assert.equal((await POST(request(origin))).status,403);}
 assert.equal(calls,1);
});
test('large completed export files stream every byte without a buffered payload',async()=>{
 const bytes=Buffer.alloc(5*1024*1024,65),{POST}=loadTypeScript('app/api/administration/exports/route.ts',{
  '@/lib/data-exports/server':{makeDataExport:async()=>({bytes,fileName:'records.csv',rows:20000,format:'csv'})},
 },{Request,Response,ReadableStream});
 const form=new FormData();form.set('kind','attendance');form.set('format','csv');const response=await POST(new Request('https://portal.example.test/api/administration/exports',{method:'POST',body:form}));
 assert.equal(response.status,200);assert.equal(response.headers.get('content-length'),null);const reader=response.body.getReader();let total=0,chunks=0;
 for(;;){const {done,value}=await reader.read();if(done)break;assert(value.length<=64*1024);assert(value.every(byte=>byte===65));total+=value.length;chunks++;}
 assert.equal(total,bytes.length);assert(chunks>1);
});
function harness(rows,options={}){
 const calls=[],events=[],ids=options.ids??['a'];
 class Query{
  constructor(){this.filters=[];this.size=1000;}
  select(columns){this.columns=columns;return this;}order(){return this;}limit(size){this.size=size;return this;}
  in(key,values){this.filters.push(row=>values.includes(row[key]));return this;}
  eq(key,value){if(!key.includes('.'))this.filters.push(row=>row[key]===value);return this;}
  gt(key,value){this.filters.push(row=>row[key]>value);return this;}
  gte(key,value){this.filters.push(row=>key.endsWith('_at')?Date.parse(row[key])>=Date.parse(value):row[key]>=value);return this;}
  lt(key,value){this.filters.push(row=>Date.parse(row[key])<Date.parse(value));return this;}
  lte(key,value){this.filters.push(row=>row[key]<=value);return this;}
  or(value){if(value.startsWith('from_branch_id'))this.filters.push(row=>ids.includes(row.from_branch_id)||ids.includes(row.to_branch_id));return this;}
  then(resolve,reject){calls.push(this);const result=rows.filter(row=>this.filters.every(fn=>fn(row))).sort((a,b)=>a.id.localeCompare(b.id)).slice(0,this.size).map(row=>Object.fromEntries(this.columns.split(',').map(key=>{const output=key.split(':')[0];return [output,row[output]??null];})));return Promise.resolve({data:result,error:options.queryError?{message:'PRIVATE_DATABASE_ERROR'}:null}).then(resolve,reject);}
 }
 const api=loadTypeScript('lib/data-exports/server.ts',{
  '@/lib/permissions-server':{requirePermission:async permission=>{assert.equal(permission,'administration.export_data');if(options.denied)throw Error('denied');return{user:{id:'actor'},permissions:options.permissions??['members.view','contributions.view','services.view','attendance.view','baptisms.view','follow_ups.view']};}},
  '@/lib/portal-branch-server':{getPortalBranchContext:async()=>({branches:ids.map(id=>({id,name:id})),branchId:ids.length===1?ids[0]:null})},
  '@/lib/supabase/admin':{createAdminClient:()=>({from:()=>new Query()})},
  '@/lib/activity/server':{recordSystemActivity:async(...args)=>events.push(args)},
 });return{...api,calls,events};
}
test('CSV/Excel export all matching pages, preserve exact amounts and never export account secrets',async()=>{
 const rows=Array.from({length:1007},(_,i)=>({id:String(i).padStart(5,'0'),church_branch_id:'a',amount:'9999999999.99',contribution_date:'2026-11-07',contributor_type:'member',password:'DO_NOT_EXPORT'}));rows.push({...rows[0],id:'outside',church_branch_id:'b'});
 const h=harness(rows),result=await h.makeDataExport({kind:'contributions',format:'csv',from:'',to:''});
 assert.equal(result.rows,1007);assert.equal(h.calls.length,2);assert.match(result.bytes.toString('utf8'),/9999999999\.99/);assert.doesNotMatch(result.bytes.toString('utf8'),/DO_NOT_EXPORT|outside/);assert.equal(h.events[0][2],'data.exported');assert.equal(h.events[0][4].rows,1007);
 const x=harness([rows[0]]),xlsx=await x.makeDataExport({kind:'contributions',format:'xlsx',from:'',to:''}),book=new ExcelJS.Workbook();await book.xlsx.load(xlsx.bytes);const sheet=book.worksheets[0],headers=sheet.getRow(1).values;assert.equal(sheet.getCell(2,headers.indexOf('amount')).value,'9999999999.99');assert.equal(sheet.views[0].ySplit,1);
});
test('export sanitizes spreadsheet formulas, fails closed on permission/query errors and never truncates a large export',async()=>{
 const h=harness([]);assert.equal(h.safeCsvCell('=HYPERLINK("x")'),'"\'=HYPERLINK(""x"")"');assert.equal(h.safeCsvCell('+63912'),'"\'+63912"');assert.equal(h.safeCsvCell('-12.50'),'"-12.50"');assert.equal(h.safeCsvCell(' a,b\nvalue'),'" a,b\nvalue"');
 await assert.rejects(harness([],{denied:true}).makeDataExport({kind:'members',format:'csv',from:'',to:''}),/denied/);
 await assert.rejects(harness([],{permissions:[]}).makeDataExport({kind:'contributions',format:'csv',from:'',to:''}),/cannot export/);
 await assert.rejects(harness([],{queryError:true}).makeDataExport({kind:'members',format:'csv',from:'',to:''}),/could not be loaded/);
 await assert.rejects(h.makeDataExport({kind:'auth.users',format:'csv',from:'',to:''}),/Choose/);
 await assert.rejects(h.makeDataExport({kind:'members',format:'csv',from:'2026-11-09',to:'2026-11-07'}),/valid date/);
 const large=harness(Array.from({length:25001},(_,i)=>({id:String(i).padStart(6,'0'),church_branch_id:'a'})));await assert.rejects(large.makeDataExport({kind:'members',format:'csv',from:'',to:''}),/exceeds 25,000/);assert.equal(large.events.length,0);
});
test('movement exports use their recorded date and redact inaccessible branch identifiers/names',async()=>{
 const h=harness([{id:'one',member_id:'member',member_name:'Member Name',kind:'transfer',from_branch_id:'b',to_branch_id:'a',from_branch_name:'Private Branch',to_branch_name:'Alpha',recorded_at:'2026-11-07T02:00:00Z'}]);
 const result=await h.makeDataExport({kind:'migrations',format:'csv',from:'2026-11-07',to:'2026-11-07'});assert.equal(result.rows,1);assert.doesNotMatch(result.bytes.toString('utf8'),/Private Branch/);assert.match(result.bytes.toString('utf8'),/Outside accessible branches/);
});

test('service exports include stored and live counts only for users with attendance access',async()=>{
 const rows=[
  {id:'1',church_branch_id:'a',status:'completed',present_count:42,excused_count:2,absent_count:3},
  {id:'2',church_branch_id:'a',status:'ongoing',present:[{count:9}],excused:[{count:1}],absent:[{count:0}]},
 ];
 const input={kind:'services',format:'csv',from:'',to:''};
 const allowed=harness(rows);
 const {bytes}=await allowed.makeDataExport(input);
 const [header,completed,ongoing]=bytes.toString().split('\r\n');
 assert.match(header,/"present_count","excused_count","absent_count"/);
 assert.match(completed,/"42","2","3"/);
 assert.match(ongoing,/"9","1","0"/);
 assert.equal(allowed.calls.length,2);
 const denied=harness(rows,{permissions:['services.view']});
 assert.doesNotMatch((await denied.makeDataExport(input)).bytes.toString(),/present_count/);
 assert.equal(denied.calls.length,1);
});
