import "server-only";
import { DECISION_SUPPORT_MAX_OUTPUT_CHARS } from "./config";
import { hasUnsupportedJudgment } from "./judgment-safeguards";
import { dataCheckLimitation } from "./data-checks";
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

const MONTHS = ["january", "february", "march", "april", "may", "june", "july", "august", "september", "october", "november", "december"];
const MONTH_NAME = "(Jan(?:uary)?|Feb(?:ruary)?|Mar(?:ch)?|Apr(?:il)?|May|June?|July?|Aug(?:ust)?|Sep(?:t(?:ember)?)?|Oct(?:ober)?|Nov(?:ember)?|Dec(?:ember)?)\\.?";

/** Calendar dates (year, month, day) that appear anywhere in the supplied input, such as the reporting range. */
function inputDates(input: unknown): Set<string> {
  const dates = new Set<string>();
  const walk = (value: unknown) => {
    if (typeof value === "string") for (const m of value.matchAll(/\b(\d{4})-(\d{2})-(\d{2})\b/g)) dates.add(`${Number(m[1])}-${Number(m[2])}-${Number(m[3])}`);
    else if (Array.isArray(value)) value.forEach(walk);
    else if (value && typeof value === "object") Object.values(value).forEach(walk);
  };
  walk(input);
  return dates;
}

/** Remove written-out dates that match a supplied date, so their day numbers are not mistaken for new figures. */
function withoutSuppliedDates(text: string, dates: Set<string>): string {
  const monthIndex = (name: string) => MONTHS.findIndex((month) => month.startsWith(name.toLowerCase().replace(".", "").slice(0, 3))) + 1;
  const known = (y: number | null, m: number, d: number) => [...dates].some((date) => {
    const [yy, mm, dd] = date.split("-").map(Number);
    return mm === m && dd === d && (y === null || yy === y);
  });
  return text
    .replace(/\b(\d{4})-(\d{2})-(\d{2})\b/g, (all, y, m, d) => known(Number(y), Number(m), Number(d)) ? " date " : all)
    .replace(new RegExp(`\\b${MONTH_NAME}\\s+(\\d{1,2})(?:st|nd|rd|th)?(?:,?\\s+(\\d{4}))?\\b`, "gi"), (all, name, d, y) => known(y ? Number(y) : null, monthIndex(name), Number(d)) ? " date " : all)
    .replace(new RegExp(`\\b(\\d{1,2})(?:st|nd|rd|th)?\\s+${MONTH_NAME}(?:,?\\s+(\\d{4}))?\\b`, "gi"), (all, d, name, y) => known(y ? Number(y) : null, monthIndex(name), Number(d)) ? " date " : all);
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
  // Dates that repeat the supplied reporting dates are not new figures; every other number must be supplied.
  const suppliedDates = inputDates(input);
  if (prose.some((text) => numericLiterals(withoutSuppliedDates(text, suppliedDates)).some((literal) => !suppliedNumbers.has(literal)))) throw new DecisionSupportError("INVALID_RESPONSE");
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
  // A system-detected inconsistency is always shown, whether or not Gemini mentioned it.
  const dataCheckNote = dataCheckLimitation(input.dataChecks);
  insight.limitations = [FOLLOW_UP_RESEARCH_QUALIFICATION, ...(dataCheckNote ? [dataCheckNote] : []),
    ...insight.limitations.filter((item) => item !== FOLLOW_UP_RESEARCH_QUALIFICATION && item !== dataCheckNote)];
  return { insight, evidence };
}
