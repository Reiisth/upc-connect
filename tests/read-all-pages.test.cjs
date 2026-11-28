const {test}=require('node:test');
const assert=require('node:assert/strict');
const {loadTypeScript}=require('./helpers/load-typescript.cjs');
const {readAllPages}=loadTypeScript('lib/supabase/read-all-pages.ts',{'server-only':{}});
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
