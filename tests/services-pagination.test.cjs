/* eslint-disable @typescript-eslint/no-require-imports -- Actual client handlers with the existing test harness. */
const test = require('node:test'), assert = require('node:assert/strict'), React = require('react');
const { clientHooks, findElement } = require('./helpers/client-hooks.cjs');
const { loadTypeScript } = require('./helpers/load-typescript.cjs');
const cards = tree => {
  const grid = findElement(tree, element => React.Children.toArray(element.props.children).some(child => child.type?.displayName === 'Card'));
  return grid ? React.Children.toArray(grid.props.children) : [];
};

test('completed table rows hide delete; ongoing and cancelled cards retain deletion', () => {
  const h=clientHooks('app/portal/services/ServicesTable.tsx',{'./ServiceLifecycleActions':{__esModule:true,default:()=>null}});
  const props={services:['ongoing','completed','cancelled'].map(status=>({id:status,name:status,churchBranchId:'a',serviceType:'worship',serviceDate:'2026-01-01',startTime:'09:00:00',status,branch:{name:'North'}})),serviceTypes:[],serviceTypeNames:{},branches:[],canEdit:true,canDelete:true,canManageAttendance:true};
  let tree=h.render(props);
  assert.equal(findElement(tree,e=>e.type.name==='DeleteServiceAction').props.serviceId,'ongoing');
  findElement(tree,e=>e.props.role==='tab'&&e.props.id.endsWith('-completed')).props.onClick();
  tree=h.render(props);
  assert.equal(findElement(tree,e=>e.type.name==='DeleteServiceAction'&&e.props.serviceId==='completed'),undefined);
  const cancelled=findElement(tree,e=>e.type==='details');
  assert.ok(findElement(cancelled,e=>e.type.name==='DeleteServiceAction'&&e.props.serviceId==='cancelled'));
});

test('creator lookup loads scoped creation events with names in one small-page query', async () => {
  const { loadServiceCreators } = loadTypeScript('app/portal/services/creators.ts', { 'server-only': {} });
  const filters = [];
  let reads = 0;
  const builder = {
    select(columns) { assert.match(columns, /profiles!system_activity_actor_id_fkey/); return this; },
    in(key, values) { filters.push([key, Array.from(values)]); return this; },
    eq(key, value) { filters.push([key, value]); return this; },
    order() { return this; },
    range() { return this; },
    async overrideTypes() {
      return { error: null, data: [
        { entity_id: 'a', actor_id: 'staff-1', actor: { display_name: ' Irene Chavez ' } },
        { entity_id: 'b', actor_id: 'staff-1', actor: { display_name: 'Irene Chavez' } },
        { entity_id: 'b', actor_id: null, actor: null },
        { entity_id: 'other', actor_id: 'staff-1', actor: { display_name: 'Irene Chavez' } },
      ] };
    },
  };
  const creators = await loadServiceCreators({ from(table) { reads++; assert.equal(table, 'system_activity'); return builder; } },
    ['a', 'b', ...Array.from({ length: 150 }, (_, index) => String(index))], ['branch']);
  assert.equal(reads, 1);
  assert.deepEqual(Object.entries(creators), [['a', 'Irene Chavez']]);
  assert.deepEqual(filters, [['resource', 'services'], ['action', 'record.created'], ['source', 'database'], ['branch_id', ['branch']]]);
});

test('service tabs show ongoing and scheduled cards and a completed table', () => {
  const h = clientHooks('app/portal/services/ServicesTable.tsx', { './ServiceLifecycleActions': { __esModule: true, default: () => null } });
  const statuses = ['ongoing', 'scheduled', 'completed', 'cancelled'];
  const props = {
    services: statuses.map(status => ({ id: status, name: status, status, serviceType: 'worship',
      churchBranchId: 'a', serviceDate: '2026-01-01', startTime: '09:00', endedAt: '2026-01-01T03:30:00Z', branch: { name: 'North' },
      createdByName: status === 'cancelled' ? undefined : 'Irene Chavez' })),
    serviceTypes: [], serviceTypeNames: {}, branches: [], canEdit: false, canManageAttendance: false,
  };
  let tree = h.render(props);
  assert.equal(cards(tree).length, 1);
  assert.ok(findElement(tree, element => element.props.href === '/portal/services/ongoing'));
  assert.ok(findElement(tree, element => element.props.label === 'Scheduled by' && element.props.service?.createdByName === 'Irene Chavez'));
  assert.equal(findElement(tree, element => element.props.href === '/portal/services/scheduled'), undefined);
  findElement(tree, element => element.props.role === 'tab' && element.props.id.endsWith('-scheduled')).props.onClick();
  tree = h.render(props);
  assert.equal(cards(tree).length, 1);
  assert.ok(findElement(tree, element => element.props.href === '/portal/services/scheduled'));
  assert.ok(findElement(tree, element => element.props.label === 'Scheduled by' && element.props.service?.createdByName === 'Irene Chavez'));
  findElement(tree, element => element.props.role === 'tab' && element.props.id.endsWith('-completed')).props.onClick();
  tree = h.render(props);
  assert.ok(findElement(tree, element => element.type.displayName === 'Table'));
  assert.ok(findElement(tree, element => element.type.displayName === 'TableHead' && element.props.children === 'Duration'));
  assert.ok(findElement(tree, element => element.type.displayName === 'TableCell' && element.props.children === '2h 30m'));
  assert.ok(findElement(tree, element => element.props.label === 'Created by' && element.props.service?.createdByName === 'Irene Chavez'));
  assert.equal(findElement(tree, element => element.type === 'details' && element.props.open === false).props.open, false);
});

test('Services paginates after filtering, resets all filters to page one and clamps changing data', () => {
  const h = clientHooks('app/portal/services/ServicesTable.tsx', { './ServiceLifecycleActions': { __esModule: true, default: () => null } });
  const services = Array.from({ length: 23 }, (_, i) => ({ id: String(i), name: `Service ${i}`, churchBranchId: i % 2 ? 'b' : 'a', serviceType: i % 2 ? 'prayer' : 'worship', status: 'completed', serviceDate: `2026-01-${String(i + 1).padStart(2, '0')}`, startTime: '09:00:00', branch: { name: 'Branch' } }));
  const props = { services, serviceTypes: [], serviceTypeNames: {}, branches: [], canEdit: false, canManageAttendance: false };
  const render = () => h.render(props);
  const rows = tree => React.Children.toArray(findElement(tree, element => element.type.displayName === 'TableBody').props.children);
  const button = (tree, label) => { const pagination = findElement(tree, e => e.type.name === 'Pagination'); return pagination && findElement(pagination.type(pagination.props), e => e.props.children === label); };
  let tree = render();
  findElement(tree, element => element.props.role === 'tab' && element.props.id.endsWith('-completed')).props.onClick();
  tree = render(); assert.equal(rows(tree).length, 10); assert.equal(button(tree, 'Previous').props.disabled, true);
  const first = rows(tree).map(e => e.key);
  button(tree, 'Next').props.onClick(); tree = render(); assert.equal(rows(tree).length, 10); assert.ok(rows(tree).every(e => !first.includes(e.key)));
  button(tree, 'Next').props.onClick(); tree = render(); assert.equal(rows(tree).length, 3); assert.equal(button(tree, 'Next').props.disabled, true);
  for (const [label, value] of [['Service Type', 'worship'], ['Service Status', 'completed']]) {
    tree = render(); const filter = findElement(tree, e => e.props['aria-label'] === label || e.props.label === label);
    filter.props.onChange(label === 'Filter by branch' ? { target: { value } } : value);
    tree = render(); assert.equal(rows(tree).length, 10); assert.equal(button(tree, 'Previous').props.disabled, true);
    button(tree, 'Next').props.onClick();
  }
  tree = render(); findElement(tree, e => e.props['aria-label'] === 'Search services').props.onChange({ target: { value: 'Service 22' } });
  tree = render(); assert.equal(rows(tree).length, 1); assert.equal(button(tree, 'Previous'), undefined);
  findElement(tree, e => e.type.name === 'ClearFiltersButton').props.onClick();
  tree = render(); assert.equal(rows(tree).length, 10); button(tree, 'Next').props.onClick();
  props.services = services.slice(0, 2); tree = render(); assert.equal(rows(tree).length, 2); assert.equal(button(tree, 'Previous'), undefined);
  findElement(tree, e => e.props['aria-label'] === 'Search services').props.onChange({ target: { value: 'missing' } });
  tree = render(); assert.equal(findElement(tree, e => e.type.name === 'Pagination'), undefined);
});

test('service cards show branch names based on the top bar, including after a page filter', () => {
  const branches = [{ id: 'a', name: 'North' }, { id: 'b', name: 'South' }];
  let branchId = null;
  const h = clientHooks('app/portal/services/ServicesTable.tsx', {
    '@/components/portal-branch-context': { usePortalBranch: () => ({ branchId, branches }) },
    './ServiceLifecycleActions': { __esModule: true, default: () => null },
  });
  const props = { branches, services: branches.map(branch => ({
    id: branch.id, name: 'Sunday Service', churchBranchId: branch.id, branch,
    serviceDate: '2026-01-01', startTime: '09:00:00', serviceType: 'worship', status: 'completed',
  })), serviceTypes: [], serviceTypeNames: {}, canEdit: false, canManageAttendance: false };
  const rows = tree => React.Children.toArray(findElement(tree, element => element.type.displayName === 'TableBody').props.children);
  let tree = h.render(props);
  findElement(tree, element => element.props.role === 'tab' && element.props.id.endsWith('-completed')).props.onClick();
  tree = h.render(props);
  assert.equal(rows(tree).length, 2);
  findElement(tree, e => e.type.name === 'PageBranchFilter').props.onChange('a');
  tree = h.render(props);
  assert.equal(rows(tree).length, 1);
  assert.ok(findElement(tree, e => e.props.children === 'North'));
  branchId = 'a';
  tree = h.render(props);
  assert.equal(rows(tree).length, 1);
  assert.equal(findElement(tree, e => e.props.children === 'North'), undefined);
});
