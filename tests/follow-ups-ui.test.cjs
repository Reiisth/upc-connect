/* eslint-disable @typescript-eslint/no-require-imports -- Node test runner uses CommonJS. */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const React = require('react');
const { renderToStaticMarkup } = require('react-dom/server');
const { followUpsHarness, ids, id } = require('./helpers/follow-ups-harness.cjs');
const { loadTypeScript } = require('./helpers/load-typescript.cjs');
const { manilaDate } = require('../lib/inactivity/calculate.ts');
const { getDueStatus, filterFollowUps } = require('../app/portal/follow-ups/types.ts');
const link = { __esModule: true, default: (props) => React.createElement('a', props) };
const withLinks = { 'next/link': link };

async function contentHtml(Page, props) {
  const element = Page(props);
  assert.equal(element.type, React.Suspense, 'Runtime reads must stay within Suspense');
  const content = element.props.children;
  return renderToStaticMarkup(await content.type(content.props));
}

test('due filters use Manila date boundaries, null dates and dates independently of outcome', () => {
  const sunday = manilaDate(new Date('2026-10-25T15:59:59Z'));
  const monday = manilaDate(new Date('2026-10-25T16:00:00Z'));
  assert.equal(getDueStatus('2026-10-25', sunday), 'today');
  assert.equal(getDueStatus('2026-10-25', monday), 'overdue');
  assert.equal(getDueStatus('2026-10-26', monday), 'today');
  assert.equal(getDueStatus('2026-10-27', monday), 'upcoming');
  assert.equal(getDueStatus(null, monday), null);
  const rows = [null, '2026-10-25', '2026-10-26', '2026-10-27'].map((nextFollowUpDate, i) => ({
    id: String(i), memberName: 'Juan Cruz', branchId: ids.a, method: 'call', outcome: 'resolved', followUpDate: '2026-10-01', nextFollowUpDate,
  }));
  const filters = { search: 'juan', branch: ids.a, method: 'call', outcome: 'resolved', dateFrom: '2026-10-01', dateTo: '2026-10-31' };
  for (const due of ['overdue', 'today', 'upcoming']) assert.equal(filterFollowUps(rows, { ...filters, due }, monday).length, 1);
  assert.equal(filterFollowUps(rows, { ...filters, search: 'Maria', due: 'all' }, monday).length, 0);
});

test('list renders joined history, useful filters and permission-gated edit actions without delete', async () => {
  for (const permissionKeys of [['follow_ups.view'], ['follow_ups.view', 'follow_ups.update', 'follow_ups.create']]) {
    const h = followUpsHarness({ permissions: permissionKeys });
    h.tables.member_follow_up_cases.push({ id: id(90), member_id: ids.member, church_branch_id: ids.a,
      opened_at: '2024-01-01T00:00:00Z', closed_at: null, close_reason: null, next_due_date: '2024-01-05' });
    h.tables.member_follow_ups[0].case_id = id(90);
    const Page = h.load('app/portal/follow-ups/page.tsx', {
      ...withLinks,
      '@/lib/use-list-state': { useListState: (key, initial) => React.useState(key === 'followUpTab' ? 'due' : initial) },
    }).default;
    const html = await contentHtml(Page);
    for (const text of ['Juan Cruz', 'Main Church', 'Staff Performer', 'No Response', 'View history']) assert.ok(html.includes(text), text);
    const tableSource = fs.readFileSync('app/portal/follow-ups/FollowUpsTable.tsx', 'utf8');
    for (const dueOption of ['Overdue', 'Due Today', 'Upcoming']) assert.ok(tableSource.includes(dueOption), dueOption);
    assert.equal(html.includes('Record Follow-up'), permissionKeys.includes('follow_ups.create'));
    assert.equal(html.includes('>Edit contact<'), permissionKeys.includes('follow_ups.update'));
    assert.ok(!/>Delete</.test(html));
  }
});

test('create page validates query preselection and offers a simple optional performer name', async () => {
  const h = followUpsHarness();
  h.tables.profiles.push({ id: ids.actor, display_name: 'Current Staff', archived_at: null });
  h.tables.user_roles.push({ user_id: ids.actor, role_id: id(40), roles: { is_staff: true, is_active: true } });
  const Page = h.load('app/portal/follow-ups/new/page.tsx', withLinks).default;
  const html = await contentHtml(Page, { searchParams: Promise.resolve({ memberId: ids.member, branchId: ids.a }) });
  assert.ok(html.includes(`name="member_id" value="${ids.member}"`));
  assert.ok(html.includes('role="combobox"'));
  assert.ok(html.includes('Follow-up Details'));
  assert.doesNotMatch(html, /Members do not need to be inactive|regardless of the member/);
  assert.ok(html.includes(`value="${ids.a}" selected=""`));
  assert.ok(html.includes('name="followed_up_by"'));
  assert.ok(!html.includes('<select id="follow-up-performer"'));
  assert.ok(!html.includes('Staff and Member'));
  await assert.rejects(contentHtml(Page, { searchParams: Promise.resolve({ memberId: ids.member, branchId: ids.b }) }), /not-found/);
  await assert.rejects(contentHtml(Page, { searchParams: Promise.resolve({ memberId: id(999) }) }), /not-found/);
});

test('follow-up groups show due indicators and open the selected record on desktop and mobile', () => {
  const { clientHooks, findElement } = require('./helpers/client-hooks.cjs');
  const table = clientHooks('app/portal/follow-ups/FollowUpsTable.tsx');
  const today = '2026-10-26';
  const rows = ['2026-10-25', today, '2026-10-27', null].map((nextFollowUpDate, index) => ({
    id: String(index), memberId: String(index), memberName: 'Member ' + index, branchId: ids.a,
    branchName: 'Main Church', followUpDate: '2026-10-01', method: 'call', outcome: 'contacted',
    nextFollowUpDate, notes: 'Notes for record ' + index,
  }));
  const props = { rows, branches: [], today, canUpdate: false };
  let tree = table.render(props);
  for (const title of ['Due and Overdue', 'Upcoming Follow-ups', 'History']) {
    assert.ok(findElement(tree, node => node.props.role === 'tab' && node.props.children[0] === title));
  }
  findElement(tree, node => node.props.role === 'tab' && node.props.children[0] === 'Due and Overdue').props.onClick();
  tree = table.render(props);
  const row = index => findElement(tree, node => node.props.mobile?.title === 'Member ' + index);
  assert.equal(row(0).props.mobile.meta.props.status, 'overdue');
  assert.equal(row(1).props.mobile.meta.props.status, 'today');
  findElement(row(1), node => node.props['aria-haspopup'] === 'dialog').props.onClick();
  tree = table.render(props);
  const modal = () => findElement(tree, node => node.type.name === 'FollowUpDetails');
  assert.equal(modal().props.record.notes, 'Notes for record 1');
  modal().props.onClose();
  tree = table.render(props);
  findElement(tree, node => node.props.role === 'tab' && node.props.children[0] === 'Upcoming Follow-ups').props.onClick();
  tree = table.render(props);
  assert.equal(row(0), undefined);
  row(2).props.mobile.onTitleClick();
  tree = table.render(props);
  assert.equal(modal().props.record.notes, 'Notes for record 2');
});

test('first contacts have their own tab and closed cases appear only in History', () => {
  const { clientHooks, findElement } = require('./helpers/client-hooks.cjs');
  const { renderToStaticMarkup } = require('react-dom/server');
  const table = clientHooks('app/portal/follow-ups/FollowUpsTable.tsx');
  const caseData = { id: id(91), memberId: ids.member, memberName: 'Juan Cruz', branchId: ids.a, branchName: 'Main Church',
    branchIsActive: true, openedDate: '2026-10-26', closedAt: null, nextDueDate: null };
  const first = { ...caseData, followUpCase: caseData, attempts: [], awaitingFirstContact: true,
    followUpDate: caseData.openedDate, nextFollowUpDate: null, method: 'call', outcome: 'needs_follow_up' };
  const closed = { ...first, id: id(92), memberName: 'Former case', followUpCase: { ...caseData, closedAt: '2026-10-26T10:00:00Z' } };
  const props = { rows: [first, closed], branches: [], today: '2026-10-26', canCreate: true, canUpdate: false };
  const tree = table.render(props);
  assert.equal(findElement(tree, node => node.props.role === 'tab').props.children[0], 'Awaiting First Contact');
  assert.equal(findElement(tree, node => node.props.role === 'tab').props['aria-selected'], true);
  const firstRow = findElement(tree, node => node.props.mobile?.title === 'Juan Cruz');
  assert.match(renderToStaticMarkup(firstRow.props.mobile.meta), /Needs First Contact/);
  assert.ok(findElement(firstRow, node => node.props.href?.includes('caseId=' + caseData.id)));
  assert.equal(firstRow.props.mobile.titleHref, undefined);
  assert.ok(findElement(firstRow, node => node.props['aria-haspopup'] === 'dialog'));
  firstRow.props.mobile.onTitleClick();
  assert.equal(findElement(table.render(props), node => node.type.name === 'FollowUpDetails').props.record.id, caseData.id);
  for (const label of ['Follow-up date', 'Method', 'Followed up by', 'Next follow-up']) {
    assert.equal(findElement(firstRow, node => node.props['data-label'] === label), undefined);
  }
  assert.equal(findElement(tree, node => node.props.mobile?.title === 'Former case'), undefined);
});

test('edit renders immutable historical identity after a transfer', async () => {
  const h = followUpsHarness({ transferred: true, permissions: ['follow_ups.update'] });
  const Page = h.load('app/portal/follow-ups/[followUpId]/edit/page.tsx', withLinks).default;
  const html = await contentHtml(Page, { params: Promise.resolve({ followUpId: ids.record }), searchParams: Promise.resolve({}) });
  assert.ok(html.includes('Juan Cruz'));
  assert.ok(html.includes('Main Church'));
  assert.ok(html.includes('Historical member and branch cannot be changed'));
  assert.ok(html.includes(`name="church_branch_id" value="${ids.a}"`));
  assert.ok(!html.includes('>Delete<'));
  assert.ok(html.includes('name="followed_up_by"'));
  assert.ok(html.includes('value="Staff Performer"'));
});

test('history uses the existing derived inactivity loader; a resolved outcome does not imply activity', async () => {
  const h = followUpsHarness({ permissions: ['follow_ups.view', 'inactivity.view'] });
  h.tables.member_follow_ups[0].outcome = 'resolved';
  h.tables.member_follow_ups[0].notes = '<script>unsafe</script>\nPastoral notes';
  let calculations = 0;
  const Page = h.load('app/portal/follow-ups/member/[memberId]/MemberHistory.tsx', {
    ...withLinks,
    '@/lib/inactivity/server': { getBranchMemberInactivity: async (branchId) => {
      assert.equal(branchId, ids.a); calculations++;
      return [{ memberId: ids.member, calculationStatus: 'evaluated', needsFollowUp: true, consecutiveAbsentWeeks: 3,
        inactivityThresholdWeeks: 3, recentAttendanceRate: 0, recentEligibleWeeks: 3, recentAttendedWeeks: 0 }];
    } },
  }).default;
  const html = await contentHtml(Page, { params: Promise.resolve({ memberId: ids.member }), searchParams: Promise.resolve({}) });
  assert.equal(calculations, 1);
  assert.ok(html.includes('Needs Follow-up') && html.includes('Resolved'));
  assert.ok(html.includes('&lt;script&gt;unsafe&lt;/script&gt;'));
  assert.ok(!html.includes('Record Follow-up') && !html.includes('>Edit<'));
});

test('transferred-member history remains accessible without revealing the inaccessible current branch context', async () => {
  const h = followUpsHarness({ transferred: true });
  const Page = h.load('app/portal/follow-ups/member/[memberId]/MemberHistory.tsx', {
    ...withLinks, '@/lib/inactivity/server': { getBranchMemberInactivity: () => { throw new Error('Must not read outside scope'); } },
  }).default;
  const html = await contentHtml(Page, { params: Promise.resolve({ memberId: ids.member }), searchParams: Promise.resolve({}) });
  assert.ok(html.includes('Original notes'));
  assert.ok(html.includes('Outside your branch access'));
  assert.ok(!html.includes('Second Church'));
  assert.ok(!html.includes('Record Follow-up'));
});

test('inactivity table offers follow-up actions only when the attendance flag needs follow-up', () => {
  const Table = loadTypeScript('app/portal/inactivity/InactivityTable.tsx', withLinks).default;
  const rows = [true, false, null].map((inactive, i) => ({ memberId: id(50 + i), branchId: ids.a, memberName: `Member ${i}`,
    calculationStatus: inactive === null ? 'eligibility_unknown' : 'evaluated', needsFollowUp: inactive,
    consecutiveAbsentWeeks: inactive === null ? null : inactive ? 3 : 0, inactivityThresholdWeeks: 3,
    recentEligibleWeeks: 0, recentAttendedWeeks: 0, recentAttendanceRate: null, lastAttendedDate: null }));
  const html = renderToStaticMarkup(React.createElement(Table, { rows, canCreateFollowUps: true, canViewFollowUps: true }));
 const document = new (require('jsdom').JSDOM)(html).window.document;
 const desktop = [...document.querySelectorAll('[data-desktop-record]')].map(row=>row.outerHTML).join('');
 const mobile = [...document.querySelectorAll('[data-mobile-record]')];
 assert.equal(mobile.length, document.querySelectorAll('[data-desktop-record]').length);
  assert.equal((desktop.match(/Record follow-up/g) || []).length, 1);
  assert.ok(html.includes(`/portal/follow-ups/new?memberId=${rows[0].memberId}&amp;branchId=${ids.a}`));
  const readOnly = renderToStaticMarkup(React.createElement(Table, { rows, canViewFollowUps: true }));
  assert.ok(!readOnly.includes('Record follow-up'));
  assert.ok(readOnly.includes('View follow-ups'));
});

test('navigation and default routing use follow_ups.view rather than role names', async () => {
  const h = followUpsHarness({ permissions: ['follow_ups.view'] });
  const Navigation = h.load('app/portal/PortalNavigation.tsx', { ...withLinks,
    'next/navigation': { usePathname: () => '/portal/follow-ups' },
  }).default;
  for (const variant of ['desktop', 'mobile']) {
    assert.ok(renderToStaticMarkup(React.createElement(Navigation, { permissions: ['follow_ups.view'], variant })).includes('Member Care'));
    assert.ok(!renderToStaticMarkup(React.createElement(Navigation, { permissions: ['follow_ups.create'], variant })).includes('Member Care'));
  }
  const Page = h.load('app/portal/page.tsx', {
    '@/lib/auth': { requireActiveAccount: async () => ({ user: h.access.user }) },
    '@/lib/permissions-server': { getCurrentUserPermissions: async () => ['follow_ups.view'] },
  }).default;
  await assert.rejects(Page(), /redirect:\/portal\/follow-ups/);
});
