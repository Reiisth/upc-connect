/* eslint-disable @typescript-eslint/no-require-imports -- Actual import parsers and server action boundaries. */
const test=require('node:test'),assert=require('node:assert/strict');
const ExcelJS=require('exceljs'),React=require('react'),{renderToStaticMarkup}=require('react-dom/server');
const {loadTypeScript}=require('./helpers/load-typescript.cjs');
const globals={Buffer,Date,File};
// The VM loader creates arrays in another realm; bridge ExcelJS's instanceof
// Array boundary while exercising its real XLSX writer and reader.
class WorkbookBridge extends ExcelJS.Workbook {
 addWorksheet(...args){const sheet=super.addWorksheet(...args),add=sheet.addRow.bind(sheet);sheet.addRow=(row,...rest)=>add(Array.isArray(row)?Array.from(row):row,...rest);return sheet;}
}
const {readImportFile,makeImportTemplate}=loadTypeScript('lib/historical-imports/files.ts',{'exceljs':{...ExcelJS,Workbook:WorkbookBridge}},globals);
const {normalizeImportRows}=loadTypeScript('lib/historical-imports/validation.ts');
const {IMPORT_KINDS,IMPORT_CATALOG}=loadTypeScript('lib/historical-imports/catalog.ts');
const memberCsv='external_id,first_name,last_name,registered_on,member_status\r\nm1,"Ana, Maria",Cruz,2000-01-01,active\r\n';
function file(text,name='members.csv'){return new File([text],name);}

test('all five blank CSV and Excel templates retain exact headers and provide Excel instructions',async()=>{
 for(const kind of IMPORT_KINDS){
  const csv=await makeImportTemplate(kind,'csv');assert.match(csv.toString(),/external_id/);
  const bytes=await makeImportTemplate(kind,'xlsx');const workbook=new ExcelJS.Workbook();await workbook.xlsx.load(bytes);
  assert.equal(workbook.worksheets[0].name,kind);assert.ok(workbook.getWorksheet('Instructions'));
  assert.deepEqual(workbook.worksheets[0].getRow(1).values.slice(1),Array.from(IMPORT_CATALOG[kind].columns,c=>c.key));
  await assert.rejects(readImportFile(file(bytes,kind+'.xlsx'),kind),/headers but no records/);
 }
});

test('CSV handles quoting, BOM and whitespace without converting IDs or money through floating point',async()=>{
 const rows=await readImportFile(file('\uFEFF'+memberCsv),'members');assert.equal(rows[0].values.first_name,'Ana, Maria');assert.equal(rows[0].row,2);
 const normalized=normalizeImportRows('members',rows,'2026-11-26');assert.equal(normalized.errors.length,0);assert.equal(normalized.valid[0].external_id,'m1');
 const giving=normalizeImportRows('contributions',[{row:2,values:{external_id:'00000001',contributor_type:'anonymous',contribution_type:'tithe',amount:'9999999999.99',contribution_date:'2000-01-01'}}],'2026-11-26');
 assert.equal(giving.valid[0].external_id,'00000001');assert.equal(giving.valid[0].data.amount,'9999999999.99');
 for(const amount of ['0','-1','0.001','10000000000.00'])assert.equal(normalizeImportRows('contributions',[{row:2,values:{external_id:'1',contributor_type:'anonymous',contribution_type:'tithe',amount,contribution_date:'2000-01-01'}}],'2026-11-26').errors.length,1);
});

test('Excel calendar dates and time cells become historical wall times; formulas and multiple data sheets are rejected',async()=>{
 const workbook=new ExcelJS.Workbook(),sheet=workbook.addWorksheet('services');
 sheet.addRow(['external_id','name','service_type','service_date','start_time','ended_at']);
 sheet.addRow(['s1','Old Worship','worship',new Date('2000-01-02T00:00:00Z'),new Date('1899-12-30T09:30:00Z'),new Date('2000-01-02T11:00:00Z')]);
 sheet.getCell('D2').numFmt='yyyy-mm-dd';sheet.getCell('E2').numFmt='hh:mm';sheet.getCell('F2').numFmt='yyyy-mm-dd hh:mm';
 const rows=await readImportFile(file(await workbook.xlsx.writeBuffer(),'services.xlsx'),'services');
 const values=normalizeImportRows('services',rows,'2026-11-26');assert.equal(values.errors.length,0);assert.equal(values.valid[0].data.start_time,'09:30:00');assert.equal(values.valid[0].data.ended_at,'2000-01-02T03:00:00.000Z');
 sheet.getCell('B2').value={formula:'1+1',result:2};
 await assert.rejects(readImportFile(file(await workbook.xlsx.writeBuffer(),'services.xlsx'),'services'),/formulas/);
 sheet.getCell('B2').value='Old Worship';workbook.addWorksheet('Another').addRow(['data']);
 await assert.rejects(readImportFile(file(await workbook.xlsx.writeBuffer(),'services.xlsx'),'services'),/one data sheet/);
});

test('file parser rejects ambiguous headers, extra values, unsupported formats and oversized batches',async()=>{
 await assert.rejects(readImportFile(file('external_id,first_name,first_name,last_name,registered_on\n1,A,B,C,2000-01-01'),'members'),/Duplicate column/);
 await assert.rejects(readImportFile(file('external_id,first_name,last_name,registered_on,account_status\n1,A,B,2000-01-01,connected'),'members'),/Unknown column/);
 await assert.rejects(readImportFile(file('first_name,last_name\nA,B'),'members'),/Missing required/);
 await assert.rejects(readImportFile(file('external_id,first_name,last_name,registered_on\n1,A,B,2000-01-01,extra'),'members'),/no column header/);
 await assert.rejects(readImportFile(file(memberCsv,'old.xls'),'members'),/older .xls/);
 await assert.rejects(readImportFile(new File([Buffer.alloc(2*1024*1024+1)],'large.csv'),'members'),/2 MB/);
 await assert.rejects(readImportFile(file('external_id,first_name,last_name,registered_on\n'+Array.from({length:501},(_,i)=>`${i},A,B,2000-01-01`).join('\n')),'members'),/500 rows/);
 const large=new ExcelJS.Workbook(),sheet=large.addWorksheet('members');sheet.addRow(['external_id','first_name','last_name','registered_on']);sheet.getCell('A503').value='beyond-limit';
 await assert.rejects(readImportFile(file(await large.xlsx.writeBuffer(),'members.xlsx'),'members'),/500 rows/);
});

test('row validation rejects duplicate IDs, future/normalized invalid dates, invalid categories and check-in facts',()=>{
 const cases=[{external_id:'one',first_name:'A',last_name:'B',registered_on:'2026-02-30'},{external_id:'one',first_name:'A',last_name:'B',registered_on:'2027-01-01'}];
 for(const values of cases)assert.equal(normalizeImportRows('members',[{row:2,values}],'2026-11-26').errors.length,1);
 const valid={external_id:'one',first_name:'A',last_name:'B',registered_on:'2000-01-01'};
 assert.equal(normalizeImportRows('members',[{row:2,values:valid},{row:3,values:valid}],'2026-11-26').errors.length,1);
 assert.equal(normalizeImportRows('attendance',[{row:2,values:{external_id:'a',member_ref:'m',service_ref:'s',attendance_status:'absent',check_in_at:'2000-01-01 09:00'}}],'2026-11-26').errors.length,1);
 assert.equal(normalizeImportRows('baptisms',[{row:2,values:{external_id:'a',member_ref:'m',baptism_type:'invalid'}}],'2026-11-26').errors.length,1);
});

test('administration importer enforces active permission/branch gates and does not stage malformed files',async()=>{
 let writes=0,allowed=false;
 const action=loadTypeScript('app/portal/administration/imports/actions.ts',{
  '@/lib/historical-imports/access':{requireImportAccess:async()=>{if(!allowed)throw Error('Denied');return{user:{id:'actor'},branchId:'branch'};}},
  '@/lib/supabase/admin':{createAdminClient:()=>{writes++;throw Error('Unexpected DB write');}},
  '@/lib/portal-invalidation':{revalidatePortalPath(){}},
 },globals);
 const form=new FormData();form.set('kind','members');form.set('source','legacy');form.set('file',file(memberCsv));
 assert.equal((await action.previewHistoricalImport(form)).error,'Denied');assert.equal(writes,0);
 allowed=true;form.set('file',file('external_id,first_name,last_name,registered_on\nm1,A,B,2099-01-01'));
 const result=await action.previewHistoricalImport(form);assert.equal(result.preview.errors,1);assert.equal(result.preview.batchId,undefined);assert.equal(writes,0);
});

test('import page renders upload, templates, field help, disabled no-branch state, and no unreviewed import action',()=>{
 const UI=loadTypeScript('app/portal/administration/imports/HistoricalImports.tsx',{'./actions':{}}).default;
 const html=renderToStaticMarkup(React.createElement(UI,{kinds:['members','attendance'],branchSelected:true,storageReady:true,history:[]}));
 assert.match(html,/Preview import/);assert.match(html,/Excel template/);assert.match(html,/CSV template/);assert.match(html,/Reference IDs/);assert.doesNotMatch(html,/Import 0 records/);
 const blocked=renderToStaticMarkup(React.createElement(UI,{kinds:['members'],branchSelected:false,storageReady:true,history:[]}));
 assert.match(blocked,/Choose one branch/);assert.match(blocked,/<fieldset disabled/);assert.doesNotMatch(blocked,/href="\/api\/administration\/imports/);
});

test('reference downloads reject missing Historical Imports permission before querying records',async()=>{
 const {canImportKind}=loadTypeScript('lib/historical-imports/access.ts');let reads=0;
 const {GET}=loadTypeScript('app/api/administration/imports/template/route.ts',{
  '@/lib/historical-imports/access':{canImportKind,requireImportAccess:async()=>({permissions:[],branchId:'branch'})},
  '@/lib/supabase/admin':{createAdminClient:()=>{reads++;throw Error('Unexpected record lookup');}},
 },{...globals,Request,Response,Uint8Array});
 assert.equal((await GET(new Request('http://test/api/administration/imports/template?kind=references'))).status,403);assert.equal(reads,0);
 assert.equal((await GET(new Request('http://test/api/administration/imports/template?kind=invalid'))).status,400);
});

test('historical import permission exposes the Administration card without relying on a role name',async()=>{
 const Page=loadTypeScript('app/portal/administration/page.tsx',{'./access':{getAdministrationHubPermissions:async()=>['administration.import_data']}}).default;
 const shell=Page(),content=shell.props.children;
 const html=renderToStaticMarkup(await content.type(content.props));
 assert.match(html,/href="\/portal\/administration\/imports"/);assert.match(html,/Historical Imports/);
 assert.doesNotMatch(html,/href="\/portal\/administration\/roles"/);
});


test('registration date is optional in files and all five kinds use the explicit import capability',async()=>{
 const {canImportKind}=loadTypeScript('lib/historical-imports/access.ts');
 for(const kind of IMPORT_KINDS){assert.equal(canImportKind(['administration.import_data'],kind),true);assert.equal(canImportKind(['members.create','services.create','attendance.record','baptisms.water.create','contributions.create'],kind),false);}
 for(const csv of ['external_id,first_name,last_name\nm1,Ana,Cruz','external_id,first_name,last_name,registered_on\nm1,Ana,Cruz,']){
  const rows=await readImportFile(file(csv),'members');const normalized=normalizeImportRows('members',rows,'2026-11-26');
  assert.equal(normalized.errors.length,0);assert.equal(normalized.valid[0].data.registered_on,null);
 }
 assert.equal(IMPORT_CATALOG.members.columns.find(column=>column.key==='registered_on').required,undefined);
});
