import type { ModuleSummary } from "@/components/module-summary";
import type { ContributionRecord } from "./types";
import { CONTRIBUTION_TYPES, PAYMENT_METHODS } from "./types";
import { validAnalyticsDate } from "@/lib/analytics/date-range";
import { manilaDate } from "@/lib/inactivity/calculate";
import { cutoffDate } from "@/lib/records-cutoff";

export const CONTRIBUTION_PAGE_SIZE = 10;
export const CONTRIBUTION_SORT_COLUMNS = ["date", "contributor", "type", "branch", "service", "payment", "amount", "recorder"] as const;
export type ContributionListQuery = {
  page: number;
  search: string;
  typeFilter: string;
  paymentFilter: string;
  excludeServiceTied?: boolean;
  from: string;
  to: string;
  sort: string;
};
export type ContributionListPage = {
  query: ContributionListQuery;
  branchId: string;
  records: ContributionRecord[];
  total: number;
  page: number;
  summary: ModuleSummary;
  dateBounds: { from: string | null; to: string | null };
};

export function defaultContributionListQuery(today = manilaDate(new Date())): ContributionListQuery {
  today = cutoffDate(today);
  const start = new Date(`${today.slice(0, 7)}-01T00:00:00Z`);
  start.setUTCMonth(start.getUTCMonth() - 5);
  return { page: 1, search: "", typeFilter: "all", paymentFilter: "all", from: start.toISOString().slice(0, 10), to: today, sort: "newest" };
}

export function normalizeContributionListQuery(input: ContributionListQuery): ContributionListQuery {
  if (!input || !Number.isSafeInteger(input.page) || input.page < 1 || input.page > 2147483647
    || typeof input.search !== "string" || input.search.length > 500
    || !["all", ...CONTRIBUTION_TYPES].includes(input.typeFilter)
    || !["all", ...PAYMENT_METHODS].includes(input.paymentFilter)
    || (input.excludeServiceTied !== undefined && typeof input.excludeServiceTied !== "boolean")
    || !validAnalyticsDate(input.from) || !validAnalyticsDate(input.to) || input.from > input.to
    || !["newest", "oldest", "name_asc", "name_desc", ...CONTRIBUTION_SORT_COLUMNS.flatMap(key => [`${key}_asc`, `${key}_desc`])].includes(input.sort)) {
    throw new Error("Choose valid contribution filters and a start date on or before the end date.");
  }
  const to = cutoffDate(input.to);
  if (input.from > to) throw new Error(`Choose a contribution start date on or before ${to}.`);
  return { page: input.page, search: input.search.trim().toLowerCase(), typeFilter: input.typeFilter,
    paymentFilter: input.paymentFilter, excludeServiceTied: input.excludeServiceTied === true, from: input.from, to, sort: input.sort };
}

export function contributionListKey(query: ContributionListQuery, branchId: string) {
  return JSON.stringify([branchId, query.page, query.search.trim().toLowerCase(), query.typeFilter, query.paymentFilter, query.excludeServiceTied === true, query.from, query.to, query.sort]);
}
