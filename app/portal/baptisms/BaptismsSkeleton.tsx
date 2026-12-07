import { RecordsListSkeleton } from "@/components/ui/records-list-skeleton";
import { BAPTISM_PAGE_SIZE } from "./types";

const columns = [
  { label: "Baptism Date", heading: "w-24", cell: "w-24" },
  { label: "Member", heading: "w-16", cell: "w-36" },
  { label: "Baptism Type", heading: "w-24", cell: "h-6 w-20 rounded-full" },
  { label: "Branch", heading: "w-16", cell: "w-24" },
  { label: "Officiated By", heading: "w-24", cell: "w-24" },
  { label: "Location", heading: "w-16", cell: "w-24" },
];

export function BaptismsSkeleton({ singleType = false, canCreate = true }: { singleType?: boolean; canCreate?: boolean }) {
  return <RecordsListSkeleton label="baptism records"
    metricLabels={singleType ? ["w-32"] : ["w-32", "w-24", "w-28"]}
    columns={columns} pageSize={BAPTISM_PAGE_SIZE} tableWidth="min-w-[1100px]"
    actionWidth={canCreate ? singleType ? "w-56" : "w-44" : undefined} memberAvatar showNote mobileMetaClassName="h-6 w-20 rounded-full" />;
}
