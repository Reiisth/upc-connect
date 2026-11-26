/* eslint-disable @typescript-eslint/no-require-imports -- Mobile disclosure, permissions, and synchronized sort behavior. */
const test=require('node:test'),assert=require('node:assert/strict'),React=require('react');
const {renderToStaticMarkup}=require('react-dom/server');
const {loadTypeScript}=require('./helpers/load-typescript.cjs');
const {clientHooks,findElement}=require('./helpers/client-hooks.cjs');
const member={id:'one',first_name:'Ana',middle_name:null,last_name:'Cruz',member_status:'active',account_status:'no_account',profile_status:'incomplete',created_at:'2026-01-01',is_archived:false,church_branch:{id:'a',name:'North'}};
test('mobile member summary keeps status beside branch and conceals action buttons under a closed disclosure',()=>{
 const {MemberMobileCard}=loadTypeScript('app/portal/members/MemberMobileCard.tsx',{'./actions':{archiveMember:async()=>{},restoreMember:async()=>{},disconnectMember:async()=>{}}});
 const html=renderToStaticMarkup(React.createElement(MemberMobileCard,{member,returnTo:'/portal/members?page=2',canArchive:true,canLinkAccount:true}));
 const summary=html.match(/<summary[\s\S]*?<\/summary>/)[0];
 assert.match(summary,/North[\s\S]*No Account/);assert.match(summary,/Profile incomplete/);assert.doesNotMatch(summary,/Connect Email|Archive Member|View Profile/);assert.doesNotMatch(html,/<details[^>]*\sopen/);
 assert.match(html,/Connect Email/);assert.match(html,/<button[^>]*class="[^"]*border-red-200[^>]*>[\s\S]*?Archive Member/);
 const restricted=renderToStaticMarkup(React.createElement(MemberMobileCard,{member,returnTo:'/portal/members',canArchive:false,canLinkAccount:false}));
 assert.doesNotMatch(restricted,/Connect Email|Archive Member|Disconnect/);assert.match(restricted,/View Profile/);
});
test('mobile and desktop member sorting share the same surname order, page reset, and default order',()=>{
 const h=clientHooks('app/portal/members/MembersTable.tsx',{'./actions':{disconnectMember:async()=>{}},'./MemberArchiveControl':{MemberArchiveControl:()=>null}});
 const members=[{...member,id:'z',first_name:'Amy',last_name:'Zulu'},{...member,id:'a',first_name:'Zoe',last_name:'Anderson'}];
 const props={members,canArchive:false,canLinkAccount:false};let tree=h.render(props);
 const menu=()=>findElement(tree,e=>e.type.name==='TableSortMenu');
 const cards=()=>React.Children.toArray(findElement(tree,e=>e.props['aria-label']==='Member cards').props.children).map(card=>card.props.member.id);
 menu().props.onChange({column:0,direction:'asc'});tree=h.render(props);assert.deepEqual(cards(),['a','z']);assert.equal(findElement(tree,e=>e.type.displayName==='Table').props.sort.direction,'asc');
 menu().props.onChange({column:0,direction:'desc'});tree=h.render(props);assert.deepEqual(cards(),['z','a']);
 menu().props.onChange(null);tree=h.render(props);assert.deepEqual(cards(),['z','a']);assert.equal(findElement(tree,e=>e.type.displayName==='Table').props.sort,null);
});

test('member and inactivity branch labels appear only in All branches on desktop and mobile',()=>{
 for(const branchId of [null,'a']){
  const stubs={
   '@/components/portal-branch-context':{usePortalBranch:()=>({branchId,branches:[{id:'a',name:'North'}]})},
   './actions':{archiveMember:async()=>{},restoreMember:async()=>{},disconnectMember:async()=>{}},
  };
  const Members=loadTypeScript('app/portal/members/MembersTable.tsx',stubs).default;
  const Inactivity=loadTypeScript('app/portal/inactivity/InactivityTable.tsx',stubs).default;
  const {JSDOM}=require('jsdom');
  const members=new JSDOM(renderToStaticMarkup(React.createElement(Members,{members:[member],canArchive:false,canLinkAccount:false}))).window.document;
  const inactivity=new JSDOM(renderToStaticMarkup(React.createElement(Inactivity,{showSummary:false,rows:[{memberId:'one',memberName:'Ana Cruz',memberStatus:'active',branchId:'a',branchName:'North',calculationStatus:'evaluated',needsFollowUp:true,consecutiveAbsentWeeks:3,inactivityThresholdWeeks:3,recentEligibleWeeks:3,recentAttendedWeeks:0,recentAttendanceRate:0,lastAttendedDate:null}]}))).window.document;
  const summaries=[members.querySelector('[aria-label="Member cards"] summary'),members.querySelector('td[data-label="Member"]'),inactivity.querySelector('[data-mobile-record] summary'),inactivity.querySelector('[data-desktop-record] td[data-label="Member"]')];
  for(const summary of summaries){assert.ok(summary);assert.equal(summary.textContent.includes('North'),branchId===null);}
  for(const summary of summaries.slice(2))assert.doesNotMatch(summary.textContent,/Needs Follow-up|Monitoring/);
  assert.match(members.querySelector('[aria-label="Member cards"] summary').textContent,/No Account/);
 }
});
