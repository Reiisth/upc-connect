/* eslint-disable @typescript-eslint/no-require-imports -- CommonJS regression harness */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const React = require('react');
const { renderToStaticMarkup } = require('react-dom/server');
const { loadTypeScript } = require('./helpers/load-typescript.cjs');
const { calculateWeeklyInactivity } = require('../lib/inactivity/calculate.ts');
const {
  filterInactivityRows, getMonitoringCounts, getAttendanceFlag, formatRecentRate,
} = require('../lib/inactivity/presentation.ts');

function rows(threshold = 3) {
  return calculateWeeklyInactivity({
    today: '2026-10-27', thresholds: new Map([['a', threshold]]),
    members: [
      { id: 'absent', branchId: 'a', registrationDate: '2026-01-05' },
      { id: 'present', branchId: 'a', registrationDate: '2026-01-05' },
      { id: 'unknown', branchId: 'a', registrationDate: null },
    ],
    services: ['2026-10-05', '2026-10-12', '2026-10-19'].map((serviceDate, i) => ({
      id: `s${i}`, serviceDate, branchId: 'a', status: 'completed',
    })),
    attendance: [{ memberId: 'present', serviceId: 's2', status: 'present' }],
  }).map((row) => ({ ...row, memberName: { absent: 'Juan Dela Cruz', present: 'Maria Santos', unknown: 'Pedro Reyes' }[row.memberId], memberStatus: row.memberId === 'unknown' ? 'inactive' : 'active' }));
}

test('presentation prioritizes inactive members, sorts streaks and keeps unknown members visible', () => {
  const data = rows();
  const ordered = filterInactivityRows([...data].reverse(), { search: '', status: 'all', minimumAbsences: 0 });
  assert.deepEqual(ordered.map((row) => row.memberId), ['absent', 'present', 'unknown']);
  assert.deepEqual(getMonitoringCounts(data), { total: 3, monitoring: 1, needsFollowUp: 1, unknown: 1 });
  assert.equal(data[0].memberId, 'absent', 'Sorting must not mutate the source');
});

test('name, derived-status and minimum-absence filters operate on calculated results', () => {
  const data = rows();
  assert.equal(filterInactivityRows(data, { search: '  MARIA ', status: 'all', minimumAbsences: 0 })[0].memberId, 'present');
  assert.equal(filterInactivityRows(data, { search: '', status: 'unknown', minimumAbsences: 0 })[0].memberId, 'unknown');
  assert.equal(filterInactivityRows(data, { search: '', status: 'all', minimumAbsences: 3 }).length, 1);
  assert.equal(filterInactivityRows(data, { search: 'missing', status: 'all', minimumAbsences: 0 }).length, 0);
});

test('attendance action opens the member attendance tab and preserves the inactivity return path', () => {
  const Table = loadTypeScript('app/portal/inactivity/InactivityTable.tsx').default;
  const render = canViewAttendance => renderToStaticMarkup(React.createElement(Table, { rows: rows(), canViewAttendance }));
  assert.doesNotMatch(render(false), /View attendance records/);
  const html = render(true);
  assert.match(html, /\/portal\/members\/absent\?tab=attendance&amp;returnTo=%2Fportal%2Finactivity/);
  assert.match(html, /View attendance records/);
});

test('monitoring links to the active case when the viewer can access follow-ups', () => {
  const Table = loadTypeScript('app/portal/inactivity/InactivityTable.tsx').default;
  const member = { ...rows()[0], activeFollowUpCaseId: 'case-1' };
  const render = canViewFollowUps => renderToStaticMarkup(React.createElement(Table, { rows: [member], canViewFollowUps }));
  assert.match(render(true), /\/portal\/follow-ups\?case=case-1/);
  assert.doesNotMatch(render(false), /case-1/);
});

test('low recent rate has no bearing on active status and percentages show their actual denominator', () => {
  const data = rows(4);
  assert.equal(data[0].recentAttendanceRate, 0);
  assert.equal(getAttendanceFlag(data[0]), 'monitoring');
  assert.equal(formatRecentRate(data[1]), '33.3% (1/3 weeks)');
  assert.equal(formatRecentRate(data[2]), '—');
});

test('rendered table shows administrative status separately from attendance flags, uncapped absences, unknown reason and neutral attendance rates', () => {
  const Table = loadTypeScript('app/portal/inactivity/InactivityTable.tsx').default;
  const data = rows();
  // Counts may exceed the threshold and must remain fully visible.
  data[0].consecutiveAbsentWeeks = 5;
  const html = renderToStaticMarkup(React.createElement(Table, { rows: data }));
  for (const text of ['Juan Dela Cruz', 'Monitoring', 'Needs Follow-up', 'Unknown', '5 / 3 weeks',
    'Missing or invalid UPC Connect registration date', '33.3% (1/3 weeks)', 'Oct 19, 2026']) assert.ok(html.includes(text), text);
  assert.ok(html.indexOf('Juan Dela Cruz') < html.indexOf('Maria Santos'));
  assert.ok(html.includes('overflow-auto'));
  assert.ok(!html.includes('Low attendance'));
  const memberStatusVisible = renderToStaticMarkup(React.createElement(Table, { rows: data, canViewMemberStatus: true, canUpdateMemberStatus: true }));
  assert.ok(memberStatusVisible.includes('aria-label="Member status: active"') && memberStatusVisible.includes('Review member status'));
  for (const heading of ['Member Status', 'Attendance Flag', 'Branch Threshold']) assert.ok(!new RegExp('<th[^>]*>' + heading + '</th>').test(memberStatusVisible));
  assert.ok(memberStatusVisible.includes('active'), 'Administrative status remains visible as its own field');
  assert.ok(!/<th[^>]*>Member Status<\/th>/.test(html) && !html.includes('Review member status'));
});

const branch = { id: 'a', name: 'Main Church', code: 'MAIN', inactivityThresholdWeeks: 3 };
const noopAction = async () => ({ status: 'success', message: 'Saved' });

test('threshold editor is absent for view-only users and available for explicit settings capability', () => {
  const Settings = loadTypeScript('app/portal/inactivity/ThresholdSettings.tsx', {
    './actions': { updateInactivityThreshold: noopAction },
  }).default;
  const readOnly = renderToStaticMarkup(React.createElement(Settings, { branch, canManage: false }));
  assert.ok(readOnly.includes('view-only access'));
  assert.ok(!readOnly.includes('<form'));
  const editable = renderToStaticMarkup(React.createElement(Settings, { branch, canManage: true }));
  assert.ok(editable.includes('Save rule'));
  assert.ok(editable.includes('name="inactivity_threshold_weeks"'));
  assert.ok(editable.includes('min="1" max="52"'));
});

test('page scopes branch selection and summary rendering under its Suspense boundary', async () => {
  const loadedBranches = [];
  const Page = loadTypeScript('app/portal/inactivity/page.tsx', {
    'next/link': { __esModule: true, default: (props) => React.createElement('a', props) },
    'next/navigation': { redirect: (url) => { throw new Error(`redirect:${url}`); } },
    '@/lib/inactivity/server': {
      getInactivityBranchOptions: async () => ({ branches: [branch], canManageSettings: false }),
      getBranchMemberInactivity: async (id) => { loadedBranches.push(id); return rows(); },
    },
    './actions': { updateInactivityThreshold: noopAction },
  }).default;
  const page = Page({ searchParams: Promise.resolve({}) });
  assert.equal(page.type, React.Suspense);
  const content = page.props.children;
  const html = renderToStaticMarkup(await content.type(content.props));
  assert.deepEqual(loadedBranches, ['a']);
  assert.ok(html.includes('Monitoring') && html.includes('Needs Follow-up') && html.includes('Unknown'));
  assert.ok(html.includes('Pedro Reyes'));
  const document = new (require('jsdom').JSDOM)(html).window.document;
  const followUp = document.querySelector('[aria-label="Members needing follow-up"]');
  const regular = document.querySelector('[aria-label="Regular members"]');
  assert.match(followUp.textContent, /Juan Dela Cruz/);
  assert.doesNotMatch(followUp.textContent, /Maria Santos|Pedro Reyes/);
  assert.match(regular.textContent, /Maria Santos/);
  assert.match(regular.textContent, /Pedro Reyes/);
  assert.doesNotMatch(regular.textContent, /Juan Dela Cruz/);
  assert.equal(regular.closest('[role="tabpanel"]').hidden, true);
  assert.equal(followUp.closest('[role="tabpanel"]').hidden, false);
  assert.equal(document.querySelector('[role="tab"][aria-selected="true"]').textContent.trim(), 'Members Needing Follow-up 1');
  assert.equal(document.querySelectorAll('table').length, 2);
  assert.equal(document.querySelectorAll('[aria-label="Selected branch monitoring totals"]').length, 1);
  assert.doesNotMatch(html, /Monitoring Rules|Attendance monitoring begins|Swipe the table/);
  assert.equal(document.querySelectorAll('input[type=search]').length, 1);
  assert.ok(document.getElementById('inactivity-search'));
  assert.equal(document.querySelector('[aria-label="Selected branch monitoring totals"]').compareDocumentPosition(document.getElementById('inactivity-search')) & 4, 4);
  assert.equal(document.querySelector('[id$="inactivity-status"]'), null);

  const forbidden = Page({ searchParams: Promise.resolve({ branch: 'unassigned' }) }).props.children;
  await forbidden.type(forbidden.props);
  assert.deepEqual(loadedBranches, ['a','a'], 'Legacy URL input cannot override the shared branch scope');
});

test('page offers only accessible branch choices and an empty state when none are available', async () => {
  for (const branches of [[], [branch, { ...branch, id: 'b', name: 'Second Church' }]]) {
    const Page = loadTypeScript('app/portal/inactivity/page.tsx', {
      'next/link': { __esModule: true, default: (props) => React.createElement('a', props) },
      'next/navigation': { redirect: (url) => { throw new Error(`redirect:${url}`); } },
      '@/lib/inactivity/server': {
        getInactivityBranchOptions: async () => ({ branches, canManageSettings: false }),
        getBranchMemberInactivity: async () => rows(),
      },
      './actions': { updateInactivityThreshold: noopAction },
    }).default;
    const content = Page({ searchParams: Promise.resolve({}) }).props.children;
    const html = renderToStaticMarkup(await content.type(content.props));
    assert.ok(html.includes(branches.length ? 'All branches' : 'No active branch access'));
    assert.doesNotMatch(html, /Follow-up Threshold Settings/, 'View-only users do not receive a settings section');
  }
});

test('navigation and default portal routing use inactivity.view without operational role checks', async () => {
  const Navigation = loadTypeScript('app/portal/PortalNavigation.tsx', {
    'next/link': { __esModule: true, default: (props) => React.createElement('a', props) },
    'next/navigation': { usePathname: () => '/portal/inactivity' },
  }).default;
  for (const variant of ['desktop', 'mobile']) {
    const visible = renderToStaticMarkup(React.createElement(Navigation, { permissions: ['inactivity.view'], variant }));
    assert.ok(visible.includes('href="/portal/inactivity"'));
    const hidden = renderToStaticMarkup(React.createElement(Navigation, { permissions: ['attendance.view'], variant }));
    assert.ok(!hidden.includes('href="/portal/inactivity"'));
  }
  const Portal = loadTypeScript('app/portal/page.tsx', {
    'next/navigation': { redirect: (url) => { throw new Error(`redirect:${url}`); } },
    '@/lib/auth': { requireActiveAccount: async () => ({ user: { id: 'custom-role-user' } }) },
    '@/lib/permissions-server': { getCurrentUserPermissions: async () => ['inactivity.view'] },
  }).default;
  await assert.rejects(Portal(), /redirect:\/portal\/inactivity/);
});

test('table initially renders at most ten members and reports pagination', () => {
  const Table = loadTypeScript('app/portal/inactivity/InactivityTable.tsx').default;
  const data = Array.from({ length: 23 }, (_, i) => ({ ...rows()[0], memberId: `member-${i}`, memberName: `Member ${String(i).padStart(2, '0')}` }));
  const html = renderToStaticMarkup(React.createElement(Table, { rows: data }));
 const document = new (require('jsdom').JSDOM)(html).window.document;
 const desktop = [...document.querySelectorAll('[data-desktop-record]')].map(row=>row.outerHTML).join('');
 const mobile = [...document.querySelectorAll('[data-mobile-record]')];
 assert.equal(mobile.length, document.querySelectorAll('[data-desktop-record]').length);
  assert.equal((desktop.match(/>Member \d{2}</g) || []).length, 10);
  assert.ok(html.includes('Page 1 of 3') && html.includes('Showing 1-10 of 23 members'));
});
