"use server";

import { activityFilters, type ActivityFilters } from "@/lib/activity/filters";
import { loadSystemActivity } from "@/lib/activity/read";
import { manilaDate } from "@/lib/inactivity/calculate";

export async function loadMoreActivity(filters: ActivityFilters, page: number) {
  const input = {
    from: filters.from, to: filters.to, search: filters.search, source: filters.source,
    action: filters.action, sort: filters.sort, branch: filters.branch, page: String(page),
  };
  return loadSystemActivity(activityFilters(input, manilaDate(new Date())));
}
