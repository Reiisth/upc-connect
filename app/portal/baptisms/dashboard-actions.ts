"use server";

import { requireBaptismPermission } from "./access";
import { baptismSummaryDates } from "./summary-dates";

export async function refreshBaptismSummary(from: string, to: string) {
  await requireBaptismPermission("baptisms.view");
  return baptismSummaryDates({ from, to });
}
