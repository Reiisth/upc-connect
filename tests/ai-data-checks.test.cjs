/* eslint-disable @typescript-eslint/no-require-imports -- Node test runner uses CommonJS. */
/* Prompt version 8: system-computed data checks, server-owned data-check note, provider retry, validator wording. */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { loadTypeScript } = require('./helpers/load-typescript.cjs');
const { serverOnly, analyticsFixture, aiServerHarness, withGeminiEnv } = require('./helpers/ai-harness.cjs');
const { buildDecisionSupportInput } = loadTypeScript('lib/ai/input.ts', serverOnly);
const { validateDecisionSupportResponse } = loadTypeScript('lib/ai/validate-response.ts', serverOnly);
const { labelDecisionSupportEvidence } = loadTypeScript('lib/ai/evidence.ts', serverOnly);
const { computeDecisionSupportDataChecks, dataCheckLimitation } = loadTypeScript('lib/ai/data-checks.ts', serverOnly);
const { withProviderRetry, PROVIDER_RETRY_DELAYS_MS } = loadTypeScript('lib/ai/retry.ts', serverOnly);
const { DecisionSupportError } = loadTypeScript('lib/ai/errors.ts', serverOnly);

const baseInput = () => buildDecisionSupportInput(analyticsFixture(), 'all_accessible_branches');
const checksFor = (input) => { const { dataChecks, ...base } = input; void dataChecks; return computeDecisionSupportDataChecks(base); };
function withChecks(input) { input.dataChecks = checksFor(input); return input; }
function response(text, evidence = ['attendance.physicalCheckIns'], limitations = ['Advisory only; human review is required.']) {
  return { executiveSummary: text, keyFindings: [{ title: 'Recorded attendance', observation: text, evidence, severity: 'info' }],
    recommendations: [{ title: 'Review records', recommendation: 'Consider authorized human review of recording completeness.',
      rationale: 'Recorded activity warrants checking comparable periods before acting.', evidence, priority: 'medium' }], limitations };
}

test('the realistic analytics fixture produces no consistency issues', () => {
  assert.deepEqual(baseInput().dataChecks.consistencyIssues, []);
});

test('trend directions and exact percentage changes are computed by the system', () => {
  const input = baseInput();
  input.attendance.trend = [
    { periodStart: '2026-01-01', completedServices: 10, physicalCheckIns: 600, uniqueMembers: 70, averagePerService: 60 },
    { periodStart: '2026-02-01', completedServices: 10, physicalCheckIns: 500, uniqueMembers: 65, averagePerService: 50 },
  ];
  input.contributions.trend = [
    { periodStart: '2026-01-01', count: 1, totalAmount: '1000.00', averageAmount: '1000.00' },
    { periodStart: '2026-02-01', count: 1, totalAmount: '3000.00', averageAmount: '3000.00' },
  ];
  input.baptisms.trend = [{ periodStart: '2026-01-01', total: 0, water: 0, holyGhost: 0 }, { periodStart: '2026-02-01', total: 4, water: 2, holyGhost: 2 }];
  const byMetric = Object.fromEntries(checksFor(input).trends.map((t) => [t.metric, t]));
  assert.deepEqual([byMetric['attendance.physicalCheckIns'].direction, byMetric['attendance.physicalCheckIns'].changePercent], ['decreased', '16.67']);
  assert.deepEqual([byMetric['contributions.totalAmount'].firstValue, byMetric['contributions.totalAmount'].lastValue, byMetric['contributions.totalAmount'].changePercent], ['1000.00', '3000.00', '200.00']);
  assert.deepEqual([byMetric['contributions.count'].direction, byMetric['contributions.count'].changePercent], ['unchanged', '0.00']);
  assert.deepEqual([byMetric['baptisms.total'].direction, byMetric['baptisms.total'].changePercent], ['increased', null], 'no percentage from a zero base');
});

test('a single period is reported as insufficient points', () => {
  const input = baseInput();
  input.contributions.trend = [{ periodStart: '2026-01-01', count: 1, totalAmount: '2000.00', averageAmount: '2000.00' }];
  const trend = checksFor(input).trends.find((t) => t.metric === 'contributions.totalAmount');
  assert.deepEqual([trend.direction, trend.changePercent, trend.points], ['insufficient_points', null, 1]);
});

for (const [name, mutate, check] of [
  ['contribution type totals', (i) => { i.contributions.byContributionType = [{ contributionType: 'love_offering', count: i.contributions.count, totalAmount: '1.00', averageAmount: null }]; }, 'contribution_type_totals_vs_overall_total'],
  ['contribution period totals', (i) => { i.contributions.trend = [{ periodStart: '2026-01-01', count: i.contributions.count, totalAmount: '1.00', averageAmount: null }]; }, 'contribution_period_totals_vs_overall_total'],
  ['attendance period check-ins', (i) => { i.attendance.trend = [{ periodStart: '2026-01-01', completedServices: i.attendance.completedServices, physicalCheckIns: i.attendance.physicalCheckIns + 1, uniqueMembers: 1, averagePerService: null }]; }, 'attendance_period_check_ins_vs_overall_check_ins'],
  ['attendance average', (i) => { i.attendance.completedServices = 5; i.attendance.physicalCheckIns = 300; i.attendance.averagePerService = 75; i.attendance.trend = []; }, 'attendance_average_vs_check_ins_per_service'],
  ['baptism types', (i) => { i.baptisms.total = i.baptisms.water + i.baptisms.holyGhost + 1; i.baptisms.trend = []; }, 'baptism_types_vs_overall_total'],
]) test(`detects inconsistent ${name}`, () => {
  const input = baseInput();
  mutate(input);
  assert.ok(checksFor(input).consistencyIssues.some((issue) => issue.check === check));
});

test('the validator adds the system data-check note even when Gemini omits the conflict', () => {
  const input = baseInput();
  input.contributions.byContributionType = [{ contributionType: 'love_offering', count: input.contributions.count, totalAmount: '1.00', averageAmount: null }];
  withChecks(input);
  const note = dataCheckLimitation(input.dataChecks);
  assert.ok(note && note.length <= 350 && note.startsWith('System data check:'));
  const { insight } = validateDecisionSupportResponse(JSON.stringify(response('Recorded attendance requires context.')), input);
  assert.ok(insight.limitations.includes(note));
  assert.equal(dataCheckLimitation(baseInput().dataChecks), null);
});

test('Gemini may quote a system-computed percentage change and cite the data-check path', () => {
  const input = baseInput();
  input.attendance.trend = [
    { periodStart: '2026-01-01', completedServices: 10, physicalCheckIns: 600, uniqueMembers: 70, averagePerService: 60 },
    { periodStart: '2026-02-01', completedServices: 10, physicalCheckIns: 500, uniqueMembers: 65, averagePerService: 50 },
  ];
  input.attendance.completedServices = 20; input.attendance.physicalCheckIns = 1100; input.attendance.averagePerService = 55;
  withChecks(input);
  const i = input.dataChecks.trends.findIndex((t) => t.metric === 'attendance.physicalCheckIns');
  const text = 'Recorded physical check-ins decreased by 16.67% from 600 to 500. These figures cannot establish why.';
  const { evidence } = validateDecisionSupportResponse(JSON.stringify(response(text, [`dataChecks.trends.${i}.changePercent`])), input);
  const labelled = labelDecisionSupportEvidence(evidence, input, []);
  assert.match(labelled[0].label, /System trend check/);
  assert.throws(() => validateDecisionSupportResponse(JSON.stringify(response('Check-ins decreased by 17.5%.')), input), (e) => e.code === 'INVALID_RESPONSE');
});

test('provider retry: temporary failures are retried, then succeed', async () => {
  let calls = 0; const waits = [];
  const result = await withProviderRetry(async () => { if (++calls < 3) throw new DecisionSupportError('PROVIDER_UNAVAILABLE'); return 'ok'; },
    { sleep: async (ms) => { waits.push(ms); } });
  assert.equal(result, 'ok'); assert.equal(calls, 3); assert.deepEqual(waits, [...PROVIDER_RETRY_DELAYS_MS]);
});
test('provider retry: configuration errors are not retried', async () => {
  let calls = 0;
  await assert.rejects(withProviderRetry(async () => { calls++; throw new DecisionSupportError('PROVIDER_KEY_INVALID'); }, { sleep: async () => {} }), (e) => e.code === 'PROVIDER_KEY_INVALID');
  assert.equal(calls, 1);
});
test('provider retry: stops after three attempts', async () => {
  let calls = 0;
  await assert.rejects(withProviderRetry(async () => { calls++; throw new DecisionSupportError('RATE_LIMITED'); }, { sleep: async () => {} }), (e) => e.code === 'RATE_LIMITED');
  assert.equal(calls, 3);
});
test('provider retry: no new attempt after the time budget', async () => {
  let calls = 0; let clock = 0;
  await assert.rejects(withProviderRetry(async () => { calls++; clock += 14_000; throw new DecisionSupportError('PROVIDER_UNAVAILABLE'); },
    { sleep: async () => {}, now: () => clock }), (e) => e.code === 'PROVIDER_UNAVAILABLE');
  assert.equal(calls, 1);
});
test('server retries a temporary provider failure once and succeeds', async () => {
  await withGeminiEnv({}, async () => {
    let calls = 0;
    const h = aiServerHarness({ providerWork: async () => {
      if (++calls === 1) throw new DecisionSupportError('PROVIDER_UNAVAILABLE');
      return JSON.stringify(response('The supplied report requires context and human review.'));
    } });
    const result = await h.generateDecisionSupportInsights({});
    assert.equal(result.ok, true);
    assert.equal(h.calls.provider.length, 2);
  });
});

// Cautious wording returned by Gemini in the version 7 final run and wrongly rejected.
const input = () => baseInput();
const accepts = (text) => assert.ok(validateDecisionSupportResponse(JSON.stringify(response(text)), input()));
const rejects = (text) => assert.throws(() => validateDecisionSupportResponse(JSON.stringify(response(text)), input()), (e) => e.code === 'INVALID_RESPONSE');
for (const text of [
  'Attendance metrics and membership records are limited by the available database entries and do not represent total organizational health or personal spiritual conditions.',
  'This aggregate amount outlines the recorded financial entries for the timeframe, while individual donor intentions or financial circumstances remain unmeasured.',
  'This summary informs financial record-keeping reviews, while donor intentions and broader financial circumstances remain unmeasured by the database.',
  'It remains uncertain whether this pattern results from incomplete data recording, a lack of scheduled services, or unrecorded administrative updates.',
  'All interpretations are based strictly on supplied aggregates and do not constitute confirmed facts about church operations or individual motivations.',
  'Zero completed services result in null attendance averages for the period.',
]) test(`accept cautious wording (v7 final run): ${text}`, () => accepts(text));
for (const text of [
  'It is unclear whether attendance fell because members lost interest.',
  'Attendance fell because members lost interest.',
  "Members' faith is weak and their commitment remains unknown.",
  'Low attendance results in weaker commitment.',
  'Reduced giving represents declining generosity.',
]) test(`still reject: ${text}`, () => rejects(text));
