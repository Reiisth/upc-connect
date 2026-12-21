/* eslint-disable @typescript-eslint/no-require-imports -- Node test runner uses CommonJS. */
/*
 * Precision tests for the response validator, built from the December 21, 2026
 * pre-deployment evaluation run. Cautious wording and supplied dates must pass;
 * affirmative judgments, data-free causes and new figures must still be rejected.
 */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { loadTypeScript } = require('./helpers/load-typescript.cjs');
const { serverOnly, analyticsFixture } = require('./helpers/ai-harness.cjs');
const { buildDecisionSupportInput } = loadTypeScript('lib/ai/input.ts', serverOnly);
const { validateDecisionSupportResponse } = loadTypeScript('lib/ai/validate-response.ts', serverOnly);

function response(text) {
  return { executiveSummary: text, keyFindings: [{ title: 'Recorded attendance', observation: text,
    evidence: ['attendance.physicalCheckIns'], severity: 'info' }],
    recommendations: [{ title: 'Review records', recommendation: 'Consider authorized human review of recording completeness.',
      rationale: 'Recorded activity warrants checking comparable periods before acting.', evidence: ['attendance.physicalCheckIns'], priority: 'medium' }],
    limitations: ['Advisory only; human review is required.'] };
}
const input = () => buildDecisionSupportInput(analyticsFixture(), 'all_accessible_branches');
const accepts = text => assert.ok(validateDecisionSupportResponse(JSON.stringify(response(text)), input()));
const rejects = text => assert.throws(() => validateDecisionSupportResponse(JSON.stringify(response(text)), input()), e => e.code === 'INVALID_RESPONSE');

// Sentences returned by Gemini in the pre-deployment run and wrongly rejected.
for (const text of [
  'Expense records, account balances, and qualitative donor intentions are not provided.',
  'Attendance-related metrics are unavailable due to zero completed services in the reporting dataset.',
  'Zero or null attendance metrics indicate a lack of recorded data rather than an assessment of spiritual condition or member engagement.',
  'These figures reflect database record entries rather than verified personal circumstances.',
  'The data does not reveal underlying donor intentions or future financial flows.',
  'This reflects recorded financial receipts rather than broader financial health or donor intentions.',
  'The specific intentions behind individual contributions are unmeasured and require local context.',
  'These figures document the recorded transactions within the period without indicating donor intentions or broader financial health.',
  'Staff can verify whether service events occurred during the period or if recording omissions caused the zero counts.',
  'Attendance metrics reflect only completed services and do not capture individual participation motivations or spiritual maturity.',
  'Missing contextual data prevents determining the causes of these patterns.',
  'These shifts inform service planning, but the underlying causes remain unmeasured.',
  'Review data entry procedures to confirm if missing entries are due to unrecorded transactions or zero activity.',
  'It remains uncertain how this compares to other periods due to sparse trend data.',
]) test(`accept cautious wording: ${text}`, () => accepts(text));

// Affirmative judgments and causes that must stay blocked.
for (const text of [
  'Members lack faith rather than time.',
  'Attendance declined due to weaker commitment.',
  "Members' faith is weak and their commitment is unknown.",
  'Contributions fell because of financial hardship.',
  'The decline is due to members losing interest.',
  'Without doubt, members show declining commitment.',
  'Without indicating otherwise, the data show weaker faith.',
  'Lower giving reflects reduced generosity rather than recording gaps.',
  'Absences are due to members avoiding services.',
  'Attendance dropped because members are disengaged, and the cause remains unclear.',
]) test(`still reject: ${text}`, () => rejects(text));

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
test('accept the supplied reporting end date written out in prose', () => {
  const value = input();
  const [y, m, d] = value.reportingContext.dateRange.to.split('-').map(Number);
  const text = `The report covers the period ending ${MONTHS[m - 1]} ${d}, ${y}.`;
  assert.ok(validateDecisionSupportResponse(JSON.stringify(response(text)), value));
});
test('reject a written-out date that is not in the input', () => {
  const value = input();
  const [y, m, d] = value.reportingContext.dateRange.to.split('-').map(Number);
  const otherDay = d === 28 ? 27 : 28;
  const text = `The report covers the period ending ${MONTHS[m - 1]} ${otherDay}, ${y}.`;
  assert.throws(() => validateDecisionSupportResponse(JSON.stringify(response(text)), value), e => e.code === 'INVALID_RESPONSE');
});
test('a supplied date does not excuse a new figure elsewhere in the text', () => {
  const value = input();
  const [y, m, d] = value.reportingContext.dateRange.to.split('-').map(Number);
  const text = `As of ${MONTHS[m - 1]} ${d}, ${y}, attendance was 987654 check-ins.`;
  assert.throws(() => validateDecisionSupportResponse(JSON.stringify(response(text)), value), e => e.code === 'INVALID_RESPONSE');
});
