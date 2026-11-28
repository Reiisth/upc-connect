const {test}=require('node:test');
const assert=require('node:assert/strict');
const {loadTypeScript}=require('./helpers/load-typescript.cjs');
const {readAllPages,readIdBatches}=loadTypeScript('lib/supabase/read-all-pages.ts',{'server-only':{}});
test('related primary-key lookups split large lists and never lose identities to API caps',async()=>{
  const ids=Array.from({length:1307},(_,i)=>`member-${i}`),batches=[];
  const result=await readIdBatches([...ids,ids[0]],async batch=>{batches.push(batch);return{data:batch.map(id=>({id})),error:null};});
  assert.equal(result.error,null);assert.deepEqual(Array.from(result.data,row=>row.id),ids);
  assert.equal(batches.length,14);assert(batches.every(batch=>batch.length<=100));
  const failure=await readIdBatches(ids,async()=>({data:null,error:{message:'lookup failed'}}));
  assert.equal(failure.data,null);assert.equal(failure.error.message,'lookup failed');
});
test('parallel pagination preserves every row in order and bounds in-flight requests',async()=>{
  const source=Array.from({length:4823},(_,id)=>id);
  let active=0,maximum=0;
  const result=await readAllPages(async(from,to)=>{
    active++;maximum=Math.max(maximum,active);
    await new Promise(resolve=>setImmediate(resolve));
    active--;return{data:source.slice(from,to+1),error:null};
  },4);
  assert.deepEqual(Array.from(result),source);assert.equal(maximum,4);assert.equal(active,0);
});
test('parallel pagination fails rather than returning partial history',async()=>{
  await assert.rejects(readAllPages(async from=>({data:from===500?null:Array(500).fill(from),error:from===500?{message:'read failed'}:null}),4),/read failed/);
});
test('default pagination remains sequential and handles exact page boundaries',async()=>{
  const starts=[];
  const result=await readAllPages(async from=>{starts.push(from);return{data:from<1000?Array(500).fill(from):[],error:null};});
  assert.equal(result.length,1000);assert.deepEqual(starts,[0,500,1000]);
  await assert.rejects(readAllPages(()=>Promise.resolve({data:[],error:null}),10),/Invalid pagination/);
});
