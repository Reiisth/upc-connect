/* eslint-disable @typescript-eslint/no-require-imports -- Read-only CommonJS verification CLI. */
/* Never prints credentials or member details. */
const { loadEnvConfig } = require('@next/env');
const { createClient } = require('@supabase/supabase-js');
const { loadTypeScript } = require('../tests/helpers/load-typescript.cjs');
loadEnvConfig(process.cwd());
const { recordsCutoff } = loadTypeScript('lib/records-cutoff.ts');
const { withRecordsCutoff } = loadTypeScript('lib/supabase/cutoff-fetch.ts', {}, { Request, Response, Headers, fetch });
const url = process.env.NEXT_PUBLIC_SUPABASE_URL, key = process.env.SUPABASE_SECRET_KEY;
if (!recordsCutoff()) throw new Error('Enable the cutoff before verifying.');
const options = { auth: { persistSession: false, autoRefreshToken: false } };
const client = createClient(url, key, { ...options, global: { fetch: withRecordsCutoff(fetch) } });
const live = createClient(url, key, options);
async function count(client, table, branch, column) {
  let q = client.from(table).select('id', { count: 'exact', head: true });
  if (branch) q = q.eq(column || (table === 'attendance_records' ? 'cutoff_service.church_branch_id' : 'church_branch_id'), branch);
  const r = await q;
  if (r.error) throw new Error(`${table}: HTTP ${r.status} ${r.error.code || ''} ${r.error.message}`);
  return r.count;
}
async function sum(branch) {
  let cents = 0n, rows = 0;
  for (let offset = 0; ; offset += 1000) {
    const result = await client.from('financial_contributions').select('id,amount').eq('church_branch_id', branch).order('id').range(offset, offset + 999);
    if (result.error) throw new Error(`Contributions sum: ${result.error.message}`);
    for (const row of result.data) { const [whole, decimal = ''] = String(row.amount).split('.'); cents += BigInt(whole) * 100n + BigInt(decimal.padEnd(2, '0')); rows++; }
    if (result.data.length < 1000) break;
  }
  return { records: rows, pesos: `${cents / 100n}.${String(cents % 100n).padStart(2, '0')}` };
}
(async () => {
  const branches = await client.from('church_branches').select('id,name').order('name');
  if (branches.error) throw new Error('Branch lookup failed.');
  const output = { cutoff: recordsCutoff(), branches: [], migrations: {}, savedReports: 0 };
  for (const branch of branches.data) {
    const tables = ['members', 'services', 'attendance_records', 'baptism_records', 'financial_contributions', 'member_follow_ups'];
    const counts = await Promise.all(tables.map(table => count(client, table, branch.id)));
    const giving = await sum(branch.id);
    output.branches.push({ branch: branch.name, records: Object.fromEntries(tables.map((table, i) => [table, counts[i]])), contributions: giving });
  }
  output.migrations.visible = await count(client, 'member_migrations');
  output.migrations.stored = await count(live, 'member_migrations');
  output.savedReports = await count(client, 'ai_report_documents');
  const actors = await live.from('user_roles').select('user_id,roles!inner(key,is_active)')
    .eq('roles.key', 'system_admin').eq('roles.is_active', true).limit(1);
  if (actors.error || !actors.data?.length) throw new Error('Cannot verify reporting RPCs without an active reporting actor.');
  const actorId = actors.data[0].user_id;
  const server = loadTypeScript('lib/analytics/server.ts', {
    '@/lib/permissions-server': { requirePermission: async () => ({ user: { id: actorId } }) },
    '@/lib/branch-access': { getUserBranchScope: async () => ({ isSystemAdmin: true, branchIds: branches.data.map(branch => branch.id) }) },
    '@/lib/supabase/admin': { createAdminClient: (options) => options?.respectRecordsCutoff === false ? live : client },
  });
  const overview = await server.getAnalyticsOverview({ range: { preset: 'custom', from: '2023-01-01', to: recordsCutoff() }, grouping: 'month' });
  output.reporting = { range: overview.range, asOfDate: overview.asOfDate, membersAtEndDate: overview.membersAtEndDate,
    nonArchivedMembers: overview.membership.nonArchivedMembers, monitoredMembers: overview.inactivity.monitoredMembers,
    contributions: { records: overview.contributions.count, pesos: overview.contributions.totalAmount }, branches: overview.branches.map(branch => ({ branch: branch.branch.name,
      nonArchivedMembers: branch.membership.nonArchivedMembers, monitoredMembers: branch.inactivity?.monitoredMembers })) };
  console.log(JSON.stringify(output, null, 2));
})().catch(error => { console.error(error.message); process.exitCode = 1; });
