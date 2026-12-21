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
const denial = /\b(?:cannot|can't|does not|do not|doesn't|don't|must not|should not|never|not enough (?:data|evidence) to|insufficient (?:data|evidence) to)\s+(?:\w+\s+){0,5}(?:infer|establish|determine|conclude|show|indicate|prove|assess|attribute|imply|mean|explain|demonstrate|judge|assume|be inferred)\b/i;

export function hasUnsupportedJudgment(text: string): boolean {
  return text.replace(/\binterest (?:income|rates?|payments?)\b/gi, "recorded financial metric").split(/(?:[.!?;\n]+|\bbut\b|\bhowever\b|\byet\b|(?:\band\s+|,\s*)(?=(?:members|donors|attendance|contributions|inactivity|this|that|they|it|the)\b))/i).some((clause) => {
    if (!judgment.test(clause) && !causation.test(clause)) return false;
    if (/^\s*[^,]+?\s+(?:cannot|can't)\s+be\s+(?:inferred|established|determined)\b/i.test(clause)) return false;
    const match = clause.match(denial) ?? clause.match(/\b(?:no evidence (?:of|that|to)|evidence is insufficient to|data is insufficient to)\b/i);
    const sensitive = clause.search(judgment.test(clause) ? judgment : causation);
    return !match || match.index! > sensitive;
  });
}
