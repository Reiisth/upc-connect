/* eslint-disable @typescript-eslint/no-require-imports -- Node test runner. */
const test = require('node:test'), assert = require('node:assert/strict');
const { loadTypeScript } = require('./helpers/load-typescript.cjs');
const { findElement } = require('./helpers/client-hooks.cjs');
const { memberHistoryNavigation, memberRecordsHref, memberRecordsNavigation } = loadTypeScript('lib/member-history-navigation.ts');
test('member history returns to its source and preserves the source across pagination', () => {
  for (const [path, label] of [['/portal/members/member-1', 'Back to Member'], ['/portal/attendance/service-1', 'Back to Service Attendance'], ['/portal/contributions', 'Back to Contributions'], ['/portal/inactivity', 'Back to Inactivity Monitoring']]) {
    const n = memberHistoryNavigation('member-1', path, '/portal/attendance', 'Back to Attendance');
    assert.equal(n.backHref, path); assert.equal(n.backLabel, label);
    const next = new URLSearchParams(n.pageHref(2).slice(1));
    assert.equal(next.get('page'), '2'); assert.equal(next.get('returnTo'), path);
  }
});

test('canonical member history links retain the originating page and query', () => {
  const source = '/portal/attendance/service-1?view.page=3&sort=name_asc';
  const url = new URL(memberRecordsHref('member-1', 'attendance', { returnTo: source, page: '2' }), 'http://test');
  assert.equal(url.pathname, '/portal/members/member-1');
  assert.equal(url.searchParams.get('tab'), 'attendance');
  assert.equal(url.searchParams.get('page'), '2');
  assert.equal(url.searchParams.get('returnTo'), source);
  assert.equal(memberRecordsNavigation('member-1', 'attendance', source).backHref, source);
  assert.equal(memberRecordsNavigation('member-1', 'attendance', url.pathname + url.search).backHref, '/portal/attendance');
});

test('previous history URLs redirect to their canonical member tab', async () => {
  for (const [tab, path] of [
    ['attendance', 'attendance/member/[memberId]'], ['baptisms', 'baptisms/member/[memberId]'],
    ['contributions', 'contributions/member/[memberId]'], ['follow-ups', 'follow-ups/member/[memberId]'],
    ['migrations', 'members/[memberId]/migrations'],
  ]) {
    const Page = loadTypeScript(`app/portal/${path}/page.tsx`, { 'next/navigation': { redirect: href => { throw Error(href); } } }).default;
    const tree = Page({ params: Promise.resolve({ memberId: 'member-1' }), searchParams: Promise.resolve({ returnTo: '/portal/inactivity?view.page=2', page: '3' }) });
    const child = tree.props.children;
    await assert.rejects(child.type(child.props), { message: memberRecordsHref('member-1', tab, { returnTo: '/portal/inactivity?view.page=2', page: '3' }) });
  }
});

test('history-only access opens the requested tab without loading the member profile', async () => {
  for (const [tab, permissions] of [['attendance', ['attendance.view']], ['attendance', ['attendance.view', 'members.view']], ['migrations', ['members.view']]]) {
    let scopedLookup = 0;
    const Page = loadTypeScript('app/portal/members/[memberId]/page.tsx', {
      '@/lib/permissions-server': { getCurrentUserPermissions: async () => permissions },
      '../data': {
        requireStaffMember: async () => { throw Error('Full profile read should not run'); },
        findStaffMember: async () => { scopedLookup++; return null; },
      },
    }).default;
    const returnTo = tab === 'migrations' ? '/portal/members/migrations?kind=transfer' : '/portal/attendance/service-1?view.page=3';
    const tree = Page({ params: Promise.resolve({ memberId: 'member-1' }), searchParams: Promise.resolve({ tab, returnTo }) });
    const content = tree.props.children;
    const page = await content.type(content.props);
    const tabs = findElement(page, element => element.props.activeTab === tab);
    assert.equal(tabs.props.tabs.length, 1);
    assert.equal(scopedLookup, permissions.includes('members.view') ? 1 : 0);
    assert.equal(findElement(page, element => element.props.title === 'Member Records').props.backHref, returnTo);
  }
});
test('direct visits and invalid return destinations use the module fallback', () => {
  for (const path of [undefined, ['x'], '//evil.example', 'https://evil.example', 'javascript:alert(1)', '/portal/members/another-member', '/portal/accounts', '/portal/attendance/../accounts']) {
    const n = memberHistoryNavigation('member-1', path, '/portal/attendance', 'Back to Attendance');
    assert.equal(n.backHref, '/portal/attendance'); assert.equal(n.backLabel, 'Back to Attendance');
    assert.equal(n.pageHref(2), '?page=2');
  }
});
