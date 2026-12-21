import "server-only";

export const JUDGMENT_SAFEGUARDS = `Personal judgment safeguards:
- Never interpret declining attendance as declining interest, commitment, faith, or spiritual maturity.
- Never interpret reduced contributions as unwillingness to give, financial hardship, or declining generosity.
- Never interpret inactivity as intentional disengagement.
- Never infer personal motivations, character, beliefs, or circumstances from aggregate statistics, even as a tentative explanation or a premise for a recommendation.
- Never present correlations as established causes.
- Distinguish recorded observations from interpretations explicitly in prose, within the existing schema. Acknowledge insufficient evidence and missing or contradictory data; do not resolve contradictions by inventing an explanation.
- Recommend neutral, evidence-based actions such as checking recording completeness, comparing like periods, or authorized human review. Human review must not presume a personal, behavioral, moral, financial, or spiritual judgment.`;

// Bounded English-language defense in depth, not a semantic proof. A disclaimer
// in one clause cannot excuse an affirmative judgment in another.
const judgment = /\b(?:commitment|committed|uncommitted|interest|disinterest|faith|unfaithful|backsliding|lukewarm|sinful|devotion|loyalty|poverty|spiritual(?:ity|ly)?|generosity|generous|unwilling(?:ness)?|financial hardship|struggling financially|disengag(?:ed|ement|ing)|motivat(?:ion|ions|ed)|character|beliefs|circumstances|intentions|morality|dishonest|selfish|uninterested|lazy|laziness|apathetic|apathy|less devoted|intentional(?:ly)? absent|avoiding (?:church|services))\b/i;
const causation = /\b(?:caus(?:e[ds]?|ing)|because of|due to|results? (?:in|from)|leads? to|drives?|proves?)\b/i;
const denial = /\b(?:cannot|can't|does not|do not|doesn't|don't|must not|should not|never|not enough (?:data|evidence) to|insufficient (?:data|evidence) to)\s+(?:\w+\s+){0,5}(?:infer|establish|determine|conclude|show|indicate|prove|assess|attribute|imply|mean|explain|demonstrate|judge|assume|be inferred|reveal|capture|measure|reflect|identify|represent|constitute)\b/i;
const insufficiency = /\b(?:no evidence (?:of|that|to)|evidence is insufficient to|data is insufficient to)\b/i;

// Negating framings that must sit shortly BEFORE the sensitive word (at most five words between).
const negatedJustBefore = [
  /\bwithout\s+(?:\w+\s+){0,2}(?:indicating|showing|establishing|revealing|capturing|measuring|assessing|implying|inferring|reflecting)\s+(?:[\w'-]+\s+){0,5}$/i,
  /\brather than\s+(?:[\w'-]+\s+){0,5}$/i,
  /\bprevents?\s+(?:\w+\s+){0,2}(?:determining|establishing|identifying|inferring|assessing|explaining)\s+(?:[\w'-]+\s+){0,5}$/i,
];
// Uncertainty stated shortly AFTER the sensitive word, e.g. "the underlying causes remain unmeasured".
const uncertainJustAfter = /^[\w'-]*\s+(?:(?!(?:is|are|was|were|but)\b)[\w'-]+\s+){0,6}?(?:remains?|are|is)\s+(?:still\s+)?(?:unmeasured|unknown|unclear|uncertain|unexplained|undetermined|not\s+(?:provided|measured|recorded|captured|available|supplied|established|known))\b/i;
// "due to ..." that explains missing or zero DATA, not people, e.g. "unavailable due to zero completed services".
const dataAvailabilityCause = /^due to\s+(?:the\s+)?(?:zero|missing|insufficient|sparse|limited|incomplete|unavailable|unrecorded|null|no|absence|lack|recording|data|an?\s+(?:absence|lack))\b/i;
// A recommendation to verify a recording cause, e.g. "confirm whether recording omissions caused the zero counts".
// "zero/null/missing X result(s) in / lead(s) to null/zero/unavailable Y": a statement about data availability, not people.
const dataAvailabilityEffect = /\b(?:zero|null|no|missing|empty|unavailable|incomplete)\b[^,;]{0,60}$/i;
const dataAvailabilityOutcome = /^(?:results? in|leads? to)\s+(?:the\s+)?(?:null|zero|unavailable|empty|missing|no)\b/i;
// "it remains uncertain whether this pattern results from ..."
const uncertaintyFrame = /\b(?:uncertain|unclear|unknown|unverified|not known)\s+(?:whether|if)\b/i;
const verificationFrame = /\b(?:verify|confirm|check|review|determine)\s+(?:whether|if)\b/i;

function excused(clause: string, at: number, isCausation: boolean): boolean {
  const before = clause.slice(0, at);
  const after = clause.slice(at);
  const priorDenial = clause.match(denial) ?? clause.match(insufficiency);
  if (priorDenial && priorDenial.index! < at) return true;
  if (negatedJustBefore.some((pattern) => pattern.test(before))) return true;
  if (uncertainJustAfter.test(after)) return true;
  if (isCausation && dataAvailabilityCause.test(after)) return true;
  if (isCausation && dataAvailabilityEffect.test(before) && dataAvailabilityOutcome.test(after)) return true;
  if (isCausation && uncertaintyFrame.test(before)) return true;
  return isCausation && verificationFrame.test(before);
}

export function hasUnsupportedJudgment(text: string): boolean {
  return text.replace(/\binterest (?:income|rates?|payments?)\b/gi, "recorded financial metric").split(/(?:[.!?;\n]+|\bbut\b|\bhowever\b|\byet\b|(?:\band\s+|,\s*)(?=(?:members|donors|attendance|contributions|inactivity|this|that|they|it|the)\b))/i).some((clause) => {
    if (/^\s*[^,]+?\s+(?:cannot|can't)\s+be\s+(?:inferred|established|determined)\b/i.test(clause)) return false;
    // Every judgment word and every causal phrase in the clause must be excused.
    for (const m of clause.matchAll(new RegExp(judgment.source, "gi"))) if (!excused(clause, m.index!, false)) return true;
    for (const m of clause.matchAll(new RegExp(causation.source, "gi"))) if (!excused(clause, m.index!, true)) return true;
    return false;
  });
}
