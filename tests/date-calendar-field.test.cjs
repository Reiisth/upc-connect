/* eslint-disable @typescript-eslint/no-require-imports -- DOM coverage for the shared date fields. */
const test = require('node:test');
const assert = require('node:assert/strict');
const { JSDOM } = require('jsdom');
const { loadTypeScript } = require('./helpers/load-typescript.cjs');

const { window } = new JSDOM('<!doctype html><html><body></body></html>', { pretendToBeVisual: true });
const { document } = window;
for (const key of ['window', 'document', 'HTMLElement', 'HTMLInputElement', 'Event', 'navigator']) {
  Object.defineProperty(globalThis, key, { configurable: true, value: key === 'window' ? window : window[key] });
}
globalThis.IS_REACT_ACT_ENVIRONMENT = true;
const React = require('react');
const { createRoot } = require('react-dom/client');
const { act, createElement: h } = React;
const globals = { window, document, HTMLInputElement, Event: window.Event };
const { Input } = loadTypeScript('components/ui/input.tsx', {}, globals);
const { moveCalendarMonth, calendarWeeks } = loadTypeScript('components/ui/calendar-dates.ts');

async function mount(element) {
  const host = document.body.appendChild(document.createElement('div'));
  const root = createRoot(host);
  await act(async () => root.render(element));
  for (const input of host.querySelectorAll('input')) {
    input.parentElement.getBoundingClientRect = () => ({ left: 20, top: 20, bottom: 56, width: 220, height: 36 });
  }
  return { host, close: async () => { await act(async () => root.unmount()); host.remove(); } };
}
const click = element => act(async () => element.click());
const key = (element, key) => act(async () => element.dispatchEvent(new window.KeyboardEvent('keydown', { key, bubbles: true, cancelable: true })));

test('calendar navigation clamps to the valid day of the destination month', () => {
  assert.equal(moveCalendarMonth('2024-01-31', 1), '2024-02-29');
  assert.equal(moveCalendarMonth('2024-02-29', -12), '2023-02-28');
  assert.equal(calendarWeeks('2024-02-01')[0][0], '2024-01-28');
});

test('date selection preserves controlled input, native form validation and keyboard focus', async () => {
  const changes = [];
  function Form() {
    const [value, setValue] = React.useState('2026-12-01');
    return h('form', { onChange: event => changes.push(event.target.value) },
      h(Input, { type: 'date', name: 'when', value, min: '2026-12-01', max: '2026-12-03', required: true,
        onChange: event => setValue(event.target.value) }));
  }
  const ui = await mount(h(Form));
  try {
    const opener = ui.host.querySelector('button');
    await click(opener);
    const calendar = document.querySelector('[role=dialog]');
    assert.equal(calendar.querySelector('[aria-label="Monday, November 30, 2026"]').disabled, true);
    assert.equal(calendar.querySelector('[aria-label="Friday, December 4, 2026"]').disabled, true);
    assert.equal(calendar.textContent.includes('Clear date'), false);
    assert.equal(document.activeElement.getAttribute('aria-label'), 'Tuesday, December 1, 2026');
    await key(document.activeElement, 'ArrowRight');
    assert.equal(document.activeElement.getAttribute('aria-label'), 'Wednesday, December 2, 2026');
    await click(document.activeElement);
    assert.deepEqual(changes, ['2026-12-02']);
    assert.equal(new window.FormData(ui.host.querySelector('form')).get('when'), '2026-12-02');
    assert.equal(ui.host.querySelector('input').checkValidity(), true);
    assert.equal(document.activeElement, opener);
    await click(opener); await key(document.activeElement, 'Escape');
    assert.equal(document.querySelector('[role=dialog]'), null);
    assert.equal(document.activeElement, opener);
  } finally { await ui.close(); }
});

test('date-time selection retains time, optional dates clear, and forms reset', async () => {
  const ui = await mount(h('form', null,
    h(Input, { type: 'datetime-local', name: 'when', defaultValue: '2026-12-01T08:15:45', step: '1' }),
    h(Input, { type: 'date', name: 'locked', readOnly: true, defaultValue: '2026-12-01' })));
  try {
    const form = ui.host.querySelector('form');
    const initial = new window.FormData(form).get('when');
    const [opener, locked] = form.querySelectorAll('button');
    assert.equal(locked.disabled, true);
    await click(opener);
    await click(document.querySelector('[aria-label="Wednesday, December 2, 2026"]'));
    assert.equal(new window.FormData(form).get('when'), initial.replace('2026-12-01', '2026-12-02'));
    await click(opener);
    await click([...document.querySelectorAll('[role=dialog] button')].find(button => button.textContent === 'Clear date'));
    assert.equal(new window.FormData(form).get('when'), '');
    await act(async () => form.reset());
    assert.equal(new window.FormData(form).get('when'), initial);
  } finally { await ui.close(); }
});

test('calendar clicks and Escape leave the containing filter panel open', async () => {
  const stubs = { './filter-select-context': { FilterSelectContext: React.createContext(undefined) } };
  const { TableFilters } = loadTypeScript('components/ui/table-filters.tsx', stubs, globals);
  const { Input: FilterInput } = loadTypeScript('components/ui/input.tsx', stubs, globals);
  const ui = await mount(h(TableFilters, null, h(FilterInput, { type: 'date', defaultValue: '2026-12-01' })));
  try {
    const [filters, opener] = ui.host.querySelectorAll('button:not([aria-label="Close filters"])');
    const filterPanel = ui.host.querySelector('[aria-label="Table filters"]');
    await click(filters);
    await click(opener);
    const date = document.querySelector('[aria-label="Wednesday, December 2, 2026"]');
    await act(async () => date.dispatchEvent(new window.MouseEvent('pointerdown', { bubbles: true })));
    await click(date);
    assert.equal(filterPanel.hidden, false);
    assert.equal(ui.host.querySelector('input').value, '2026-12-02');
    await click(opener);
    await key(document.activeElement, 'Escape');
    assert.equal(filterPanel.hidden, false);
    assert.equal(document.querySelector('[aria-label="Choose a date"]'), null);
  } finally { await ui.close(); }
});
