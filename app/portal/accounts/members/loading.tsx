import { RecordsListSkeleton } from "@/components/ui/records-list-skeleton";

const columns = [
  { label: "Email", heading: "w-32", cell: "w-32" },
  { label: "Linked Members", heading: "w-28", cell: "w-28" },
  { label: "Count", heading: "w-12", cell: "w-12" },
  { label: "Actions", heading: "size-6", cell: "size-6" },
];

export default function Loading() {
  return <RecordsListSkeleton label="member accounts" metricLabels={["w-28", "w-24"]}
    columns={columns} pageSize={10} tableWidth="min-w-[760px]" actionWidth="w-40"
    showBranchCard={false} featuredFullWidth={false} showRowEnd={false} />;
}
