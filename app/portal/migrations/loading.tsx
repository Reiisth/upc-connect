import { RecordsListSkeleton } from "@/components/ui/records-list-skeleton";

const columns = [
  { label: "Recorded Date", heading: "w-24", cell: "w-32" },
  { label: "Member", heading: "w-16", cell: "w-32" },
  { label: "Movement", heading: "w-20", cell: "h-6 w-20 rounded-full" },
  { label: "From", heading: "w-12", cell: "w-28" },
  { label: "To", heading: "w-8", cell: "w-28" },
];

export default function Loading() {
  return <RecordsListSkeleton label="migration records" columns={columns} metricLabels={[]}
    pageSize={10} tableWidth="min-w-[700px]" actionWidth="w-44" showRowEnd={false}
    memberAvatar mobileMetaClassName="h-6 w-20 rounded-full" />;
}
