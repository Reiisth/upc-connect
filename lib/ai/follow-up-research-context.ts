import "server-only";

// Dataset-specific documentation, not a permanent classification of follow-up records.
// Retire/revise this context when the research history is removed or aggregate provenance
// becomes available. Do not infer that later legitimate records are hypothetical.
export const FOLLOW_UP_RESEARCH_QUALIFICATION = "Historical follow-up activities in the current research dataset (November 2025–October 2026) are hypothetical, not verified church activities. Activity aggregates do not separate provenance. Attendance-derived inactivity flags are separate and based on actual attendance records.";

export const FOLLOW_UP_RESEARCH_INSTRUCTIONS = `Research dataset qualification:
- Historical recorded follow-up activities for November 2025–October 2026 in the current research dataset are hypothetical because the church did not maintain historical follow-up records. This does not classify later legitimate records as hypothetical.
- followUps and branches followUpsInRange, latestNeedsFollowUpMembers and overdueLatestNextFollowUps describe recorded activities, not attendance-derived requirements. Their counts, methods, outcomes, overdue contacts and trends may include hypothetical history; aggregate provenance is not separated, including latest-as-of measures outside the selected range. Do not present them as actual church activities or evidence of ministry effectiveness.
- inactivity and branches inactivity are distinct attendance-derived indicators based on actual attendance records. These may support cautious human review of follow-up requirements; recorded hypothetical contacts do not establish that these requirements were addressed.
- Never use recorded follow-up activity aggregates to justify factual conclusions or operational recommendations about actual church performance. Do not cite followUps or branch activity fields in recommendations. Any discussion of these activities must explicitly say hypothetical research activity and cannot imply verified ministry effectiveness. Include this research qualification in limitations. Do not infer that every record, or any future legitimate activity, is hypothetical.`;

export function isRecordedFollowUpEvidence(path: string) {
  return path.startsWith("followUps.") || /^branches\.\d+\.(?:followUpsInRange|latestNeedsFollowUpMembers|overdueLatestNextFollowUps)$/.test(path);
}
