/* eslint-disable @typescript-eslint/no-require-imports -- Node test runner uses CommonJS. */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { loadTypeScript } = require('./helpers/load-typescript.cjs');
const { serverOnly, analyticsFixture, aiServerHarness, withGeminiEnv, dates, today } = require('./helpers/ai-harness.cjs');
const { assembleAnalytics, emptyAnalyticsAggregates } = loadTypeScript('lib/analytics/assemble.ts');
const { buildDecisionSupportInput } = loadTypeScript('lib/ai/input.ts', serverOnly);
const { validateDecisionSupportResponse } = loadTypeScript('lib/ai/validate-response.ts', serverOnly);
function response(text) {
  return { executiveSummary: text, keyFindings: [{ title: 'Recorded attendance', observation: text,
    evidence: ['attendance.physicalCheckIns'], severity: 'info' }],
    recommendations: [{ title: 'Review records', recommendation: 'Consider authorized human review of recording completeness.',
      rationale: 'Recorded activity warrants checking comparable periods before acting.', evidence: ['attendance.physicalCheckIns'], priority: 'medium' }],
    limitations: ['Advisory only; human review is required.'] };
}
const rejected = [
  'Declining attendance indicates declining member commitment.',
  'Members have weaker faith and spiritual maturity.',
  'Reduced contributions indicate financial hardship.',
  'Members are unwilling to give and less generous.',
  'Inactivity reflects intentional disengagement.',
  'Attendance reveals member motivations and character.',
  'Attendance fell because of poor leadership.',
  'We cannot infer faith, but members are less committed.',
  'Attendance may indicate declining interest.',
  'We cannot infer faith and members are less committed.',
  'Members are backsliding.',
  'Attendance shows spiritual decline.',
  'There is no evidence of weak faith, members are less committed.',
  'Fewer contributions reveal difficult personal circumstances.',
];
for (const text of rejected) {
  for (const field of ['executiveSummary', 'observation', 'recommendation', 'rationale', 'title', 'limitation']) {
    test(`reject ${field}: ${text}`, () => {
      const value = response('Recorded attendance requires context.');
      if (field === 'executiveSummary') value.executiveSummary = text;
      else if (field === 'observation') value.keyFindings[0].observation = text;
      else if (field === 'limitation') value.limitations[0] = text;
      else value.recommendations[0][field] = text;
      const input = buildDecisionSupportInput(analyticsFixture(), 'all_accessible_branches');
      assert.throws(() => validateDecisionSupportResponse(JSON.stringify(value), input), e => e.code === 'INVALID_RESPONSE');
    });
  }
}
for (const [name, points, average, text] of [
  ['increasing', [3, 9], 4.5, 'Recorded attendance increased across the supplied points.'],
  ['declining', [9, 3], 4.5, 'Recorded attendance declined. These aggregates cannot establish declining commitment or faith.'],
  ['unchanged', [9, 9], 4.5, 'Recorded attendance was unchanged across the supplied points.'],
  ['zero recorded activity', [0, 0], null, 'There is zero recorded attendance. This does not establish intentional disengagement.'],
  ['incomplete', [], null, 'Attendance data is incomplete. We cannot infer personal circumstances or financial hardship.'],
  ['contradictory', [3, 9], 99, 'The supplied attendance values are contradictory. Evidence is insufficient to explain the discrepancy.'],
]) {
  test(`accept ${name} synthetic fixture and neutral human review`, () => {
    const fixture = name === 'zero recorded activity'
      ? assembleAnalytics({ aggregates: emptyAnalyticsAggregates(), branches: [], inactivity: [],
        range: dates.resolveAnalyticsDateRange(undefined, today), grouping: 'week', asOfDate: today })
      : analyticsFixture();
    fixture.attendance.trend = points.map((n, i) => ({ periodStart: `2026-10-${i ? '12' : '05'}`, completedServices: name === 'zero recorded activity' ? 0 : 2, physicalCheckIns: n, uniqueMembers: n, averagePerService: name === 'zero recorded activity' ? null : n / 2 }));
    fixture.attendance.physicalCheckIns = points.reduce((sum, n) => sum + n, 0);
    fixture.attendance.completedServices = name === 'zero recorded activity' ? 0 : points.length * 2;
    fixture.attendance.uniqueMembers = fixture.attendance.physicalCheckIns;
    fixture.attendance.averagePerService = average === null ? null : fixture.attendance.physicalCheckIns / fixture.attendance.completedServices;
    if (name === 'contradictory') fixture.attendance.averagePerService = average;
    fixture.attendance.byServiceType = [];
    fixture.attendance.weekly = [];
    const input = buildDecisionSupportInput(fixture, 'all_accessible_branches');
    const before = JSON.stringify(input);
    assert.ok(validateDecisionSupportResponse(JSON.stringify(response(text)), input));
    assert.equal(JSON.stringify(input), before);
  });
}
for (const text of [
  'There is insufficient evidence to infer declining generosity.',
  'There is no evidence of declining generosity.',
  'The evidence is insufficient to assess member commitment.',
  'Declining faith cannot be inferred from attendance.',
  'Human review should not assume declining faith.',
  'Interest income requires separate financial records.',
  'Aggregate records do not prove that attendance causes contribution changes.',
  'We cannot determine member beliefs or motivations from these records.',
]) test(`accept explicit uncertainty: ${text}`, () => {
  assert.ok(validateDecisionSupportResponse(JSON.stringify(response(text)), buildDecisionSupportInput(analyticsFixture(), 'all_accessible_branches')));
});
test('mocked provider judgments fail at server boundary; neutral review succeeds', async () => {
  await withGeminiEnv({}, async () => {
    for (const [text, expected] of [[rejected[0], false], ['The supplied report requires context and human review.', true]]) {
      const h = aiServerHarness({ response: JSON.stringify(response(text)) });
      const result = await h.generateDecisionSupportInsights({});
      assert.equal(result.ok, expected);
      assert.equal(h.calls.provider.length, 1);
    }
  });
});
