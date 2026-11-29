// Deterministic, fictional church records. No real personal/contact data is used.
import assert from 'node:assert/strict';
export const day = (date, offset = 0) => new Date(Date.parse(`${date}T00:00:00Z`) + offset * 86400000).toISOString().slice(0, 10);
export const id = (kind, n) => `ab${String(kind).padStart(2, '0')}0000-0000-4000-8000-${String(n).padStart(12, '0')}`;
export const ACCOUNTS = [
  ['admin', 'system_admin', 'Irene', null, 'Chavez', '1968-03-17'],
  ['accounting', 'accounting_officer', 'Maria Lourdez', null, 'Chavez', '1989-05-12'],
  ['usher', 'usher', 'Erwin', 'Reyes', 'Chavez', '1987-08-24'],
  ['pastor', 'pastor', 'Guji', null, 'Lutero', '1974-02-10'],
  ['evangelism', 'evangelism_officer', 'Fernan', null, 'Idea', '1983-09-09'],
  ['spiritualministries', 'spiritual_ministry_officer', 'Garrel', null, 'Lutero', '1997-11-06'],
].map(([key, role, first_name, middle_name, last_name, birth_date]) => ({ key, role, first_name, middle_name, last_name, birth_date, email: `${key}@upc-connect.org`, name: [first_name, middle_name, last_name].filter(Boolean).join(' ') }));
const surnames = 'Chavez,Lutero,Idea,Reyes,Santos,Garcia,Mendoza,Bautista,Ramos,Castillo,Navarro,Aquino,Mercado,Villanueva,Flores,Cruz,Dela Cruz,Del Rosario,Evangelista,Santiago,Torres,Manalo,Dimaculangan,Marasigan,Hernandez,Perez,Rivera,Lopez,Gonzales,Soriano,De Leon,Austria,Atienza,Macalintal,De Castro,Aguila,Vergara,Ona,Ilagan,Andal,Caringal,Balmes,Dizon,Lacson,Tolentino,Panganiban,Malabanan,Magtibay,Alcantara,Carandang,Lajara,Magsino,Cuenca,Rosales,Salazar,Valencia,Sarmiento,Morales,Roxas,Abad,Pascual,Luna,Buenaventura,De Jesus,Enriquez,Castro,Solis,Dimaano,Macatangay,De Villa,Tibayan,Manigbas,Magadia,Dinglasan,Briones'.split(',');
const male = 'Jose,Juan,Pedro,Antonio,Ricardo,Roberto,Ernesto,Eduardo,Rogelio,Danilo,Renato,Alfredo,Fernando,Emmanuel,Joel,Allan,Arnel,Noel,Jun,Michael,Mark Anthony,John Paul,Christian,Joshua,Daniel,Jerome,Carlo,Paolo,Patrick,Francis,Joseph,Gabriel,Miguel,Rafael,Nathan,Elijah,David,Matthew,Angelo,Jomar,Jerwin,Ryan,Adrian,Justin,Kevin,Jericho,Reynaldo,Marvin,Melvin,Jonathan,Jeremiah,Luis'.split(',');
const female = 'Maria,Teresa,Corazon,Gloria,Erlinda,Marites,Lourdes,Luz,Remedios,Cristina,Elizabeth,Rosario,Leonora,Virginia,Marilou,Jennifer,Michelle,Maricel,Joy,Grace,Sharon,Ruth,Esther,Deborah,Leah,Sarah,Rachel,Rebekah,Abigail,Hannah,Angela,Angelica,Patricia,Camille,Christine,Kristine,Nicole,Sofia,Isabella,Andrea,Bianca,Trisha,Janine,Alyssa,Janelle,Joanna,Marielle,Charmaine,Rose Ann,Mary Ann,Anne,Mae'.split(',');
const fullName = m => [m.first_name,m.middle_name,m.last_name].filter(Boolean).join(' ');
export const ageOn = (birth, date) => Number(date.slice(0,4))-Number(birth.slice(0,4))-(date.slice(5)<birth.slice(5)?1:0);
function rng(seed=907213) { return () => { seed = (Math.imul(seed,1664525)+1013904223)>>>0; return seed/4294967296; }; }
export function generatePresentation(anchor, departments) {
  assert.match(anchor,/^2026-\d{2}-\d{2}$/);
  const random=rng(), integer=(lo,hi)=>lo+Math.floor(random()*(hi-lo+1)), pick=xs=>xs[integer(0,xs.length-1)];
  const shuffled=xs=>xs.map(x=>({x,r:random()})).sort((a,b)=>a.r-b.r).map(v=>v.x);
  const between=(lo,hi)=>day(lo,integer(0,Math.floor((Date.parse(hi)-Date.parse(lo))/86400000)));
  const branches=['Batangas City','Bauan'].map((name,i)=>({id:id(0,i+1),name,code:i?'BAUAN':'BATANGAS_CITY',city:name,province:'Batangas',country:'Philippines',is_active:true,inactivity_threshold_weeks:3}));
  const serviceTypes=[{key:'sunday_morning',name:'Sunday Service',is_active:true},{key:'prayer_meeting',name:'Prayer Meeting',is_active:true},{key:'candlelight_service',name:'Candlelight Service',is_active:true}];
  const members=[],households=[],parents={},names=new Set(),staff={};
  function addMember(branch,household,gender,age,last,middle,registered,exact=null) {
    let name,first;
    do { first=exact?.first_name??pick(gender==='male'?male:female); name=[first,exact?exact.middle_name:middle,last].filter(Boolean).join(' '); } while(names.has(name)&&!exact);
    assert(!names.has(name)); names.add(name);
    const birth=exact?.birth_date??`${2026-age}-${String(integer(1,12)).padStart(2,'0')}-${String(integer(1,28)).padStart(2,'0')}`;
    registered=registered<day(birth,60)?day(birth,60):registered;
    const actualAge=ageOn(birth,anchor), dept=departments.find(d=>d.name===(actualAge<13?'Faith Kid':actualAge<30?'Youth Ministries':gender==='male'?'Men Department':'Ladies Ministries'))??departments[0];
    const row={id:id(1,members.length+1),first_name:first,middle_name:exact?exact.middle_name:middle,last_name:last,birth_date:birth,gender,church_branch_id:branch.id,department_id:dept.id,zone:integer(1,5),member_status:'active',account_status:exact?'connected':'no_account',accepted_at:exact?`${anchor}T08:00:00+08:00`:null,profile_status:'incomplete',first_attendance_date:registered,created_at:`${registered}T08:00:00+08:00`,is_archived:false};
    members.push(row); household.members.push(row.id); if(exact)staff[exact.key]=row.id; return row;
  }
  // Requested staff and their relatives share the same branch/household attendance.
  for(const branch of branches) {
    const branchStart=members.length;
    const branchTarget=branch===branches[0]?455:303;
    if(branch===branches[0]) {
      for(const group of [[ACCOUNTS[1],ACCOUNTS[2]],[ACCOUNTS[0]],[ACCOUNTS[3],ACCOUNTS[5]],[ACCOUNTS[4]]]) {
        const h={id:households.length+1,branch:branch.id,members:[],registered:'2022-12-15'}; households.push(h);
        for(const a of group)addMember(branch,h,['admin','accounting'].includes(a.key)?'female':'male',40,a.last_name,a.middle_name,h.registered,a);
        if(group.length===2&&group[0].key==='accounting') {
          const child=addMember(branch,h,'female',12,'Chavez','Santos',h.registered);parents[child.id]=[staff.accounting,staff.usher];
        }
      }
    }
    for(let family=0;family<60;family++) {
      const last=surnames[(family+(branch===branches[0]?3:21))%surnames.length],maiden=pick(surnames.filter(s=>s!==last));
      const registered=family<58?between('2022-12-01','2022-12-28'):between('2023-01-01',anchor);
      const h={id:households.length+1,branch:branch.id,members:[],registered}; households.push(h);
      const father=addMember(branch,h,'male',integer(39,64),last,random()<.18?null:pick(surnames.filter(s=>s!==last)),registered);
      const mother=addMember(branch,h,'female',integer(37,60),last,random()<.18?null:maiden,registered);
      for(let child=0;child<2;child++) {
        const childAge=family<5&&child===1?integer(4,7):integer(10,17);
        const m=addMember(branch,h,random()<.5?'male':'female',childAge,last,random()<.12?null:maiden,registered);
        parents[m.id]=[father.id,mother.id];
      }
    }
    while(members.length-branchStart<branchTarget) {
      const registered=members.length-branchStart<branchTarget-15?between('2022-12-01','2022-12-28'):between('2023-01-01',anchor);
      const h={id:households.length+1,branch:branch.id,members:[],registered};households.push(h);
      const last=pick(surnames);addMember(branch,h,random()<.5?'male':'female',integer(24,78),last,random()<.2?null:pick(surnames.filter(s=>s!==last)),registered);
    }
  }
  const byMember=new Map(members.map(m=>[m.id,m]));
  // Stable low-income cohort (exactly 10%); never a contributor in any period.
  const poverty=new Set(shuffled(members.filter(m=>!Object.values(staff).includes(m.id))).slice(0,75).map(m=>m.id));
  const wealthy=shuffled(members.filter(m=>ageOn(m.birth_date,anchor)>35&&!poverty.has(m.id))).slice(0,12).map(m=>m.id);
  const quietHouseholds=new Set(households.filter(h=>h.members.length>1&&!h.members.some(m=>Object.values(staff).includes(m))).slice(8,18).map(h=>h.id));
  const inactive=shuffled(members.filter(m=>!Object.values(staff).includes(m.id))).slice(0,54);
  const statusChanges=[],initialChanges=new Map(),inactiveChanges=new Map();
  for(const m of members){const change={branch_id:m.church_branch_id,recorded_at:m.created_at,active_delta:1,inactive_delta:0};statusChanges.push(change);initialChanges.set(m.id,change);}
  for(const m of inactive) {
    m.member_status='inactive';const date=between(m.created_at.slice(0,10)>'2026-01-01'?m.created_at.slice(0,10):'2026-01-01',anchor);
    const change={branch_id:m.church_branch_id,recorded_at:`${date}T18:00:00+08:00`,active_delta:-1,inactive_delta:1};statusChanges.push(change);inactiveChanges.set(m.id,change);
  }
  // Single adults can transfer independently; departed members return before today.
  const migrations=[],transfers=new Map(),absences=new Map();
  const singles=shuffled(households.filter(h=>h.members.length===1&&!h.members.some(m=>Object.values(staff).includes(m))).map(h=>byMember.get(h.members[0])).filter(m=>m.created_at.slice(0,10)<'2025-01-01'));
  for(let n=0;n<24;n++) {
    const m=singles[n],date=between('2025-01-01',anchor),to=m.church_branch_id,from=branches.find(b=>b.id!==to).id;transfers.set(m.id,{date,from,to});
    migrations.push({id:id(7,migrations.length+1),member_id:m.id,kind:'transfer',from_branch_id:from,to_branch_id:to,member_name:fullName(m),from_branch_name:branches.find(b=>b.id===from).name,to_branch_name:branches.find(b=>b.id===to).name,recorded_at:`${date}T12:00:00+08:00`});
    initialChanges.get(m.id).branch_id=from;
    // All selected transfer members become inactive, if applicable, after transfer.
    const change=inactiveChanges.get(m.id);
    if(change&&change.recorded_at.slice(0,10)<date)change.recorded_at=`${date}T18:00:00+08:00`;
    statusChanges.push({branch_id:from,recorded_at:`${date}T12:00:00+08:00`,active_delta:-1,inactive_delta:0},{branch_id:to,recorded_at:`${date}T12:00:00+08:00`,active_delta:1,inactive_delta:0});
  }
  for(let n=24;n<34;n++) {
    const m=singles[n],leave=between('2024-01-01','2025-05-01'),returned=day(leave,integer(60,180));absences.set(m.id,{leave,returned});
    for(const [kind,date] of [['departure',leave],['return',returned]])migrations.push({id:id(7,migrations.length+1),member_id:m.id,kind,from_branch_id:kind==='departure'?m.church_branch_id:null,to_branch_id:kind==='return'?m.church_branch_id:null,member_name:fullName(m),from_branch_name:kind==='departure'?branches.find(b=>b.id===m.church_branch_id).name:null,to_branch_name:kind==='return'?branches.find(b=>b.id===m.church_branch_id).name:null,recorded_at:`${date}T12:00:00+08:00`});
    statusChanges.push({branch_id:m.church_branch_id,recorded_at:`${leave}T12:00:00+08:00`,active_delta:-1,inactive_delta:0},{branch_id:m.church_branch_id,recorded_at:`${returned}T12:00:00+08:00`,active_delta:1,inactive_delta:0});
  }
  const branchOn=(m,date)=>{const t=transfers.get(m.id);return t&&date<t.date?t.from:m.church_branch_id;};
  const eligible=(m,date)=>{const a=absences.get(m.id);return m.created_at.slice(0,10)<=date&&m.birth_date<=date&&!(a&&date>=a.leave&&date<a.returned);};
  const services=[],attendance=[],contributions=[],serviceStats=[];
  const season=[0,.01,.07,.09,-.05,-.13,-.09,-.12,-.05,.01,.08,.14];
  for(let date='2023-01-01';date<=day(anchor,7);date=day(date,1)) {
    const weekday=new Date(`${date}T00:00:00Z`).getUTCDay(),candle=date.endsWith('12-31');
    const types=[...(weekday===0?['sunday_morning']:weekday===5?['prayer_meeting']:[]),...(candle?['candlelight_service']:[])];
    for(const type of types)for(const branch of branches) {
      const completed=date<=anchor,time=type==='prayer_meeting'?'19:00:00':type==='candlelight_service'?'18:00:00':'09:00:00';
      const service={id:id(2,services.length+1),church_branch_id:branch.id,name:serviceTypes.find(t=>t.key===type).name,service_type:type,service_date:date,start_time:time,status:completed?'completed':'scheduled',ended_at:completed?`${date}T${type==='sunday_morning'?'11:00:00':type==='prayer_meeting'?'20:30:00':'20:00:00'}+08:00`:null};services.push(service);
      if(!completed)continue;
      const local=members.filter(m=>eligible(m,date)&&branchOn(m,date)===branch.id),month=Number(date.slice(5,7))-1;
      const main=branch===branches[0];
      const target=type==='candlelight_service'?Math.min(local.length-8,(main?integer(350,390):integer(255,280))):type==='sunday_morning'?Math.max(200,Math.min(300,Math.round((main?270:228)+season[month]*175+integer(-22,22)+(Number(date.slice(0,4))-2023)*2))):Math.max(100,Math.round((main?160:123)+season[month]*100+integer(-18,18)));
      const present=new Set(),localIds=new Set(local.map(m=>m.id));
      const units=households.map(h=>({h,rows:h.members.map(m=>byMember.get(m)).filter(m=>localIds.has(m.id))})).filter(u=>u.rows.length);
      for(const {h,rows}of shuffled(units)) {
        if(quietHouseholds.has(h.id)&&date>=day(anchor,-49)&&type!=='candlelight_service')continue;
        if(present.size+rows.length>target)continue;
        for(const m of rows)present.add(m.id);
      }
      assert(present.size>=target-3,`Insufficient roster ${date} ${branch.name}: ${present.size}/${target}`);
      const presentAdults=local.filter(m=>present.has(m.id)&&ageOn(m.birth_date,date)>=18&&!poverty.has(m.id));
      for(const m of local)attendance.push({id:id(3,attendance.length+1),service_id:service.id,member_id:m.id,attendance_status:present.has(m.id)?'present':random()<.06?'excused':'absent',method:'manual',check_in_time:present.has(m.id)?`${date}T${time}+08:00`:null});
      let collection=0,targetCollection=Math.round(((main?16200:12500)+season[month]*12000+integer(-1800,1800))/100)*100;
      targetCollection=Math.max(10500,Math.min(19000,targetCollection));
      const donors=shuffled(presentAdults);
      const largeGift=(type==='candlelight_service'||random()<.035)?donors.find(m=>wealthy.includes(m.id)):null;
      const addGift=(m,amount)=>{collection+=amount;contributions.push({id:id(5,contributions.length+1),member_id:m.id,service_id:service.id,church_branch_id:branch.id,contribution_date:date,amount,contribution_type:random()<.7?'tithe':'love_offering',contributor_type:'member',visitor_name:null,payment_method:pick(['cash','cash','cash','gcash','bank_transfer'])});};
      for(const m of donors.filter(m=>m!==largeGift)) { if(collection>=targetCollection)break;addGift(m,pick([500,600,700,750,800,900,1000])); }
      if(largeGift)addGift(largeGift,pick([5000,7500,10000,15000,25000]));
      assert(collection>=10000);
      serviceStats.push({id:service.id,date,type,branch:branch.id,attendees:present.size,collection,eligible:local.length,donors:contributions.filter(c=>c.service_id===service.id).length});
    }
  }
  // Include this year's year-end event without fabricating future attendance.
  for(const branch of branches)if(!services.some(s=>s.service_date==='2026-12-31'&&s.church_branch_id===branch.id&&s.service_type==='candlelight_service'))services.push({id:id(2,services.length+1),church_branch_id:branch.id,name:'Candlelight Service',service_type:'candlelight_service',service_date:'2026-12-31',start_time:'18:00:00',status:'scheduled',ended_at:null});
  const baptisms=[];
  const candidates=shuffled(members.filter(m=>ageOn(m.birth_date,anchor)>=8));assert(candidates.length>=705);
  for(const m of candidates.slice(0,705)) {
    const eighth=`${Number(m.birth_date.slice(0,4))+8}${m.birth_date.slice(4)}`;
    const earliest=[m.created_at.slice(0,10),'2023-01-01',eighth].sort().at(-1),date=between(earliest,anchor);
    baptisms.push({id:id(6,baptisms.length+1),member_id:m.id,church_branch_id:branchOn(m,date),baptism_type:'water',baptism_date:date,officiated_by:'Guji Lutero',location:branches.find(b=>b.id===branchOn(m,date)).name});
    if(random()<.57) {const hgDate=between(date,anchor);baptisms.push({id:id(6,baptisms.length+1),member_id:m.id,church_branch_id:branchOn(m,hgDate),baptism_type:'holy_ghost',baptism_date:hgDate,officiated_by:'Garrel Lutero',location:branches.find(b=>b.id===branchOn(m,hgDate)).name});}
  }
  const followUps=[];
  for(const h of households.filter(h=>quietHouseholds.has(h.id)))for(const member of h.members.filter(m=>ageOn(byMember.get(m).birth_date,anchor)>=18)) {
    const date=day(anchor,-integer(1,24));followUps.push({id:id(4,followUps.length+1),member_id:member,church_branch_id:h.branch,follow_up_date:date,method:pick(['call','message','visit']),outcome:pick(['contacted','no_response','needs_follow_up']),next_follow_up_date:day(anchor,integer(1,7)),followed_up_by:'Guji Lutero',notes:pick(['Check on the family and arrange a visit.','Follow up on recent absences.','Offer prayer and practical support.']),created_at:`${date}T15:00:00+08:00`});
  }
  return {anchor,start:'2023-01-01',branches,serviceTypes,members,services,attendance,contributions,baptisms,followUps,migrations,statusChanges,staff,households,parents,poverty:[...poverty],wealthy,serviceStats};
}
export function validatePresentation(d) {
  assert.equal(d.members.length,758);assert.equal(new Set(d.members.map(fullName)).size,758);
  assert.equal(d.baptisms.filter(b=>b.baptism_type==='water').length,705);
  assert.equal(new Set(d.baptisms.map(b=>`${b.member_id}/${b.baptism_type}`)).size,d.baptisms.length);
  assert(!/demo/i.test(JSON.stringify(d)),'Forbidden text in records');
  const members=new Map(d.members.map(m=>[m.id,m])),services=new Map(d.services.map(s=>[s.id,s]));
  const present=new Set(d.attendance.filter(a=>a.attendance_status==='present').map(a=>`${a.service_id}/${a.member_id}`));
  for(const a of d.attendance) {
    const m=members.get(a.member_id),s=services.get(a.service_id);assert(m&&s);assert(m.created_at.slice(0,10)<=s.service_date);assert.equal(s.status,'completed');
    if(a.attendance_status==='present'&&ageOn(m.birth_date,s.service_date)<18)assert(d.parents[m.id]?.some(p=>present.has(`${s.id}/${p}`)),`Child without parent: ${m.id} ${s.service_date}`);
  }
  for(let date=d.start;date<=d.anchor;date=day(date,1)) {
    const weekday=new Date(`${date}T00:00:00Z`).getUTCDay();if(![0,5].includes(weekday))continue;
    for(const b of d.branches)assert(d.services.some(s=>s.service_date===date&&s.church_branch_id===b.id&&s.service_type===(weekday===0?'sunday_morning':'prayer_meeting')&&s.status==='completed'));
  }
  for(const s of d.serviceStats) {
    if(s.type==='sunday_morning')assert(s.attendees>=200&&s.attendees<=300);
    if(s.type==='prayer_meeting')assert(s.attendees>=100);
    if(s.type==='candlelight_service')assert(s.attendees>=(s.branch===d.branches[0].id?320:245));
    assert(s.collection>=10000);
  }
  for(const c of d.contributions) {assert(!d.poverty.includes(c.member_id));assert(present.has(`${c.service_id}/${c.member_id}`));assert(ageOn(members.get(c.member_id).birth_date,c.contribution_date)>=18);assert(c.amount>=500&&(c.amount<=1000||d.wealthy.includes(c.member_id)));}
  for(const b of d.baptisms){const m=members.get(b.member_id);assert(b.baptism_date<=d.anchor&&b.baptism_date>=m.created_at.slice(0,10));if(b.baptism_type==='water')assert(ageOn(m.birth_date,b.baptism_date)>=8);}
  for(const b of d.branches) {
    const changes=d.statusChanges.filter(c=>c.branch_id===b.id);assert.equal(changes.reduce((n,c)=>n+c.active_delta,0),d.members.filter(m=>m.church_branch_id===b.id&&m.member_status==='active').length);assert.equal(changes.reduce((n,c)=>n+c.inactive_delta,0),d.members.filter(m=>m.church_branch_id===b.id&&m.member_status==='inactive').length);
  }
  const [main, secondary]=d.branches.map(branch=>branch.id);
  const count=(rows,branch)=>rows.filter(row=>row.church_branch_id===branch).length;
  assert(count(d.members,main)>=d.members.length*.6);
  for(const rows of [d.baptisms,d.contributions])assert(count(rows,main)>count(rows,secondary));
  const sum=(branch,key)=>d.serviceStats.filter(service=>service.branch===branch).reduce((total,service)=>total+service[key],0);
  for(const key of ['attendees','collection'])assert(sum(main,key)>sum(secondary,key));
  const cols=d.serviceStats.map(s=>s.collection),att=type=>d.serviceStats.filter(s=>s.type===type).map(s=>s.attendees);
  return {members:d.members.length,water_baptisms:705,holy_ghost_baptisms:d.baptisms.filter(b=>b.baptism_type==='holy_ghost').length,history:[d.start,d.anchor],branches:d.branches.map(b=>b.name),services:d.services.length,completed_services:d.serviceStats.length,attendance_records:d.attendance.length,sunday_attendance:[Math.min(...att('sunday_morning')),Math.max(...att('sunday_morning'))],friday_attendance:[Math.min(...att('prayer_meeting')),Math.max(...att('prayer_meeting'))],candlelight_attendance:[Math.min(...att('candlelight_service')),Math.max(...att('candlelight_service'))],average_collection:Math.round(cols.reduce((a,b)=>a+b,0)/cols.length),typical_collections_share:cols.filter(c=>c>=10000&&c<=20000).length/cols.length,largest_gift:Math.max(...d.contributions.map(c=>c.amount)),contributions:d.contributions.length,poverty_members:d.poverty.length,children:d.members.filter(m=>ageOn(m.birth_date,d.anchor)<18).length,without_middle_name:d.members.filter(m=>!m.middle_name).length,migration_records:d.migrations.length,follow_ups:d.followUps.length};
}
