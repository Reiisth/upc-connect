import { filteredModuleSummary } from "@/lib/filtered-module-summary";
import { memberNameSortKey } from "@/lib/member-name";
import { CONTRIBUTION_PAGE_SIZE, type ContributionListPage, type ContributionListQuery } from "./list-query";
import { contributorName, type ContributionRecord } from "./types";

export type ContributionWorkingSet = {
  from: string;
  to: string;
  records: ContributionRecord[];
};

const DAY = 86_400_000;
const isoDate = (time: number) => new Date(time).toISOString().slice(0, 10);
const compare = (a: string, b: string) => a < b ? -1 : a > b ? 1 : 0;

export function filterContributionWorkingSet(
  dataset: ContributionWorkingSet,
  { from, to, search, typeFilter, paymentFilter, excludeServiceTied }: Omit<ContributionListQuery, "page" | "sort">,
  branchId: string,
) {
  const start = Date.parse(from);
  const previousStart = start - (Date.parse(to) - start + DAY);
  if (previousStart < Date.parse(dataset.from) || to > dataset.to) return null;

  const filtered = dataset.records.filter(row =>
    (branchId === "all" || row.churchBranchId === branchId)
    && (typeFilter === "all" || row.contributionType === typeFilter)
    && (paymentFilter === "all" || row.paymentMethod === paymentFilter)
    && (!excludeServiceTied || (!row.serviceId && !row.deletedServiceName))
    && contributorName(row).toLowerCase().includes(search),
  );
  const summary = filteredModuleSummary({
    module: "contributions", from, to, totals: [], trend: [], breakdown: [],
    comparison: { from: isoDate(previousStart), to: isoDate(start - DAY), totals: [] },
  }, filtered, { metricsOnly: true });
  return { summary, records: filtered.filter(row => row.contributionDate >= from && row.contributionDate <= to) };
}

export function sortContributionRecords(records: ContributionRecord[], sort: string) {
  const [column, direction] = (sort === "newest" ? "date_desc" : sort === "oldest" ? "date_asc" : sort).split("_");
  function key(row: ContributionRecord) {
    switch (column) {
      case "date": return row.contributionDate;
      case "name": return contributorName(row);
      case "contributor": return row.contributorType === "member"
        ? memberNameSortKey(contributorName(row), row.memberLastName) : contributorName(row);
      case "type": return row.contributionType;
      case "branch": return [row.branch?.name, row.branch?.code].filter(Boolean).join(" ");
      case "service": return row.serviceName ?? "—";
      case "payment": return row.paymentMethod;
      case "amount": return row.amount.padStart(32, "0");
      case "recorder": return row.recordedByName ?? (row.recordedBy ? "Staff account" : "—");
      default: return "";
    }
  }
  return records.map(row => ({ row, key: key(row).toLowerCase() })).sort((a, b) =>
    compare(a.key, b.key) * (direction === "desc" ? -1 : 1)
    || (column === "name" ? 0 : compare(b.row.contributionDate, a.row.contributionDate))
    || compare(a.row.id, b.row.id),
  ).map(({ row }) => row);
}

export function paginateContributionRecords(
  records: ContributionRecord[], query: ContributionListQuery, branchId: string,
  summary: ContributionListPage["summary"], dateBounds: ContributionListPage["dateBounds"],
): ContributionListPage {
  const page = Math.max(1, Math.min(query.page, Math.ceil(records.length / CONTRIBUTION_PAGE_SIZE)));
  const start = (page - 1) * CONTRIBUTION_PAGE_SIZE;
  return { query, branchId, page, total: records.length, summary, dateBounds,
    records: records.slice(start, start + CONTRIBUTION_PAGE_SIZE) };
}
