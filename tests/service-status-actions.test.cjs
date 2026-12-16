/* eslint-disable @typescript-eslint/no-require-imports -- Node client event harness. */
const test = require('node:test'), assert = require('node:assert/strict');
const { clientHooks, findElement } = require('./helpers/client-hooks.cjs');

for (const status of ['ongoing', 'scheduled']) {
  test(`${status} named action reviews the correct action and only saves after confirmation`, async () => {
    const calls = [];
    const h = clientHooks('app/portal/services/ServiceLifecycleActions.tsx', {
      './actions': {
        previewServiceCompletion: async id => { calls.push(['preview', id]); return { name: 'Sunday Worship', serviceDate: '2026-12-13', branchName: 'North Branch', present: 3, excused: 1, absent: 0, missing: 2 }; },
        finishService: async (...args) => calls.push(['finish', ...args]),
      },
      'next/navigation': { useRouter: () => ({ refresh: () => calls.push(['refresh']) }) },
    });
    const render = () => h.render({ id: 'service', status });
    const actionLabel = status === 'ongoing' ? 'Complete service' : 'Cancel service';
    const modal = tree => findElement(tree, e => typeof e.props.onConfirm === 'function');
    let tree = render();
    findElement(tree, e => e.props.children === actionLabel).props.onClick();
    await h.settle(); tree = render();
    assert.equal(modal(tree).props.open, true);
    assert.equal(modal(tree).props.title, status === 'ongoing' ? 'Complete Service?' : 'Cancel Service?');
    assert.deepEqual(calls, status === 'ongoing' ? [['preview', 'service']] : []);
    if (status === 'ongoing') {
      const html = require('react-dom/server').renderToStaticMarkup(modal(tree).props.children);
      assert.match(html, /Sunday Worship/);
      assert.match(html, /Dec 13, 2026/);
      assert.match(html, /North Branch/);
      assert.match(html, /Recorded member check-ins/);
      assert.match(html, />3</);
      assert.match(modal(tree).props.description, /cannot be reverted or permanently deleted/);
      assert.doesNotMatch(html, /No member check-ins have been recorded/);
    }
    modal(tree).props.onClose(); tree = render();
    assert.equal(modal(tree).props.open, false);
    findElement(tree, e => e.props.children === actionLabel).props.onClick();
    await h.settle(); tree = render();
    modal(tree).props.onConfirm(); await h.settle();
    assert.ok(calls.some(call => call[0] === 'finish' && call[1] === 'service' && call[2] === (status === 'ongoing' ? 'completed' : 'cancelled')));
  });
}

test('zero member check-ins require an explicit warning even with Excused or Absent records', async () => {
  const calls = [];
  const h = clientHooks('app/portal/services/ServiceLifecycleActions.tsx', {
    './actions': {
      previewServiceCompletion: async () => ({ name: 'Empty Worship', serviceDate: '2026-12-13', branchName: 'South', present: 0, excused: 2, absent: 1, missing: 4 }),
      finishService: async (...args) => calls.push(args),
    },
    'next/navigation': { useRouter: () => ({ refresh() {} }) },
  });
  const render = () => h.render({ id: 'empty', status: 'ongoing', toolbar: true });
  findElement(render(), e => typeof e.props.onClick === 'function' && e.props.children?.some?.(child => child === 'Complete Service')).props.onClick();
  await h.settle();
  const modal = findElement(render(), e => typeof e.props.onConfirm === 'function');
  assert.equal(calls.length, 0);
  assert.equal(modal.props.open, true);
  assert.equal(modal.props.destructive, true);
  const html = require('react-dom/server').renderToStaticMarkup(modal.props.children);
  assert.match(html, /role="alert"/);
  assert.match(html, /No member check-ins have been recorded/);
  assert.match(html, /still count it in members’ attendance calculations/);
  assert.match(html, /will be marked Absent/);
  modal.props.onClose();
  assert.equal(calls.length, 0, 'dismissing the warning never completes the service');
});

test('failed completion preview never opens a confirmation or writes a completion', async () => {
  const h = clientHooks('app/portal/services/ServiceLifecycleActions.tsx', {
    './actions': { previewServiceCompletion: async () => { throw Error('Review unavailable'); }, finishService: async () => assert.fail('unexpected completion') },
  });
  const render = () => h.render({ id: 'service', status: 'ongoing' });
  findElement(render(), e => e.props.children === 'Complete service').props.onClick();
  await h.settle();
  const tree = render();
  assert.equal(findElement(tree, e => typeof e.props.onConfirm === 'function').props.open, false);
  assert.match(require('react-dom/server').renderToStaticMarkup(tree), /Review unavailable/);
});
