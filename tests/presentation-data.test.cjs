const {test}=require('node:test');
const assert=require('node:assert/strict');
test('production presentation records meet the full attendance, family, giving and baptism contract',async()=>{
  const {generatePresentation,validatePresentation}=await import('../scripts/presentation-data.mjs');
  const departments=['Accounting','Evangelism','Faith Kid','Ladies Ministries','Men Department','Spiritual Ministries','Ushering','Youth Ministries'].map((name,i)=>({id:`department-${i}`,name}));
  const data=generatePresentation('2026-11-28',departments);
  const result=validatePresentation(data);
  assert(result.typical_collections_share>.9);
  assert(result.average_collection>=10000&&result.average_collection<=20000);
  assert(result.children>100&&result.without_middle_name>50);
  // Seasonal change must remain visible despite independent service-level noise.
  const avg=month=>{const s=data.serviceStats.filter(s=>s.type==='sunday_morning'&&Number(s.date.slice(5,7))===month);return s.reduce((n,s)=>n+s.attendees,0)/s.length;};
  assert(avg(12)>avg(6)+20);
  assert.equal(data.services.filter(s=>s.service_type==='candlelight_service'&&s.status==='completed').length,6);
  assert.equal(Object.keys(data.staff).length,6);
  console.log(JSON.stringify(result));
});
