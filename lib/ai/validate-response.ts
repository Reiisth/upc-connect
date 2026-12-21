import "server-only";
import { DECISION_SUPPORT_MAX_OUTPUT_CHARS } from "./config";
import { hasUnsupportedJudgment } from "./judgment-safeguards";
import { DecisionSupportError } from "./errors";
import { decisionSupportEvidenceIndex } from "./input";
import { decisionSupportInsightSchema } from "./schemas";
import { FOLLOW_UP_RESEARCH_QUALIFICATION, isRecordedFollowUpEvidence } from "./follow-up-research-context";
import type { DecisionSupportInput, DecisionSupportEvidence } from "./types";

/** Compare numeric literals as decimal text, including large currency values. No floating money conversion. */
function numericLiterals(value: string): string[] {
  return (value.match(/-?\d+(?:,\d{3})*(?:\.\d+)?/g) ?? []).map((token) => {
    const [whole, fraction = ""] = token.replaceAll(",", "").split(".");
    const normalizedWhole = whole.replace(/^(-?)0+(?=\d)/, "$1");
    const normalizedFraction = fraction.replace(/0+$/, "");
    return `${normalizedWhole === "-0" ? "0" : normalizedWhole}${normalizedFraction ? `.${normalizedFraction}` : ""}`;
  });
}

export function validateDecisionSupportResponse(raw: unknown, input: DecisionSupportInput) {
  if (typeof raw !== "string" || raw.length > DECISION_SUPPORT_MAX_OUTPUT_CHARS) throw new DecisionSupportError("INVALID_RESPONSE");
  let value: unknown;
  try { value = JSON.parse(raw); } catch { throw new DecisionSupportError("INVALID_RESPONSE"); }
  const parsed = decisionSupportInsightSchema.safeParse(value);
  if (!parsed.success) throw new DecisionSupportError("INVALID_RESPONSE");
  const insight = parsed.data;
  const index = decisionSupportEvidenceIndex(input);
  const paths = new Set([...insight.keyFindings.flatMap((finding) => finding.evidence), ...insight.recommendations.flatMap((item) => item.evidence)]);
  if ([...paths].some((path) => !index.has(path))) throw new DecisionSupportError("INVALID_RESPONSE");
  const evidence: DecisionSupportEvidence[] = [...paths].map((path) => ({ path, value: index.get(path)! }));

  // A bounded guard against novel numeric claims, not a proof that prose correctly interprets its evidence.
  const suppliedNumbers = new Set([...index.values()].flatMap((scalar) => typeof scalar === "string" || typeof scalar === "number" ? numericLiterals(String(scalar)) : []));
  // The trusted research-context years may also be repeated in provider limitations.
  for (const literal of numericLiterals(FOLLOW_UP_RESEARCH_QUALIFICATION)) suppliedNumbers.add(literal);
  const prose = [insight.executiveSummary, ...insight.limitations,
    ...insight.keyFindings.flatMap((item) => [item.title, item.observation]),
    ...insight.recommendations.flatMap((item) => [item.title, item.recommendation, item.rationale])];
  if (prose.some(hasUnsupportedJudgment)) throw new DecisionSupportError("INVALID_RESPONSE");
  const automaticMemberStatusAction = /\b(?:automatically\s+)?(?:set|change|update|mark|classify|switch)\s+(?:the\s+)?(?:administrative\s+)?member\s+status\b(?:.{0,60}\bautomatically\b)?/i;
  if (prose.some((text) => automaticMemberStatusAction.test(text))) throw new DecisionSupportError("INVALID_RESPONSE");
  if (prose.some((text) => numericLiterals(text).some((literal) => !suppliedNumbers.has(literal)))) throw new DecisionSupportError("INVALID_RESPONSE");
  // Activity provenance is not separated by the aggregate RPC. Fail closed on
  // recommendations citing it; attendance-derived inactivity evidence remains usable.
  if (insight.recommendations.some((item) => item.evidence.some(isRecordedFollowUpEvidence))) throw new DecisionSupportError("INVALID_RESPONSE");
  for (const finding of insight.keyFindings) {
    if (finding.evidence.some(isRecordedFollowUpEvidence)) {
      finding.observation = `Recorded activity may include hypothetical research activity; provenance is not separated: ${finding.observation}`;
      if (finding.observation.length > 600) throw new DecisionSupportError("INVALID_RESPONSE");
    }
  }
  // Server-owned qualification survives model omissions and is saved/rendered by
  // the existing limitations path. Preserve every provider limitation as well.
  insight.limitations = [FOLLOW_UP_RESEARCH_QUALIFICATION, ...insight.limitations.filter((item) => item !== FOLLOW_UP_RESEARCH_QUALIFICATION)];
  return { insight, evidence };
}
