import { RecordsListSkeleton } from "@/components/ui/records-list-skeleton";
import { CONTRIBUTION_PAGE_SIZE } from "./list-query";

const metricLabels = ["w-24", "w-28", "w-28"];
const columns = [
  { label: "Date", heading: "w-12", cell: "w-24" },
  { label: "Contributor", heading: "w-24", cell: "w-36" },
  { label: "Type", heading: "w-12", cell: "h-6 w-16 rounded-full" },
  { label: "Branch", heading: "w-16", cell: "w-24" },
  { label: "Service", heading: "w-16", cell: "w-28" },
  { label: "Payment Method", heading: "w-28", cell: "w-16" },
  { label: "Amount", heading: "w-16", cell: "w-20" },
];

export default function Loading() {
  return <RecordsListSkeleton label="contributions" metricLabels={metricLabels} columns={columns}
    pageSize={CONTRIBUTION_PAGE_SIZE} tableWidth="min-w-[1280px]" actionWidth="w-36" memberAvatar />;
}
