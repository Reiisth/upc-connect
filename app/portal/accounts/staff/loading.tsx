import { RecordsListSkeleton } from "@/components/ui/records-list-skeleton";

const columns = [
  { label: "Staff", heading: "w-24", cell: "w-24" },
  { label: "Email", heading: "w-32", cell: "w-32" },
  { label: "Roles", heading: "w-20", cell: "w-20" },
  { label: "Branch Access", heading: "w-28", cell: "w-28" },
  { label: "Status", heading: "w-16", cell: "w-16" },
  { label: "Last Sign-in", heading: "w-24", cell: "w-24" },
  { label: "Created", heading: "w-20", cell: "w-20" },
  { label: "Actions", heading: "size-6", cell: "size-6" },
];

export default function Loading() {
  return <RecordsListSkeleton label="staff accounts" metricLabels={["w-28", "w-24"]}
    columns={columns} pageSize={10} tableWidth="min-w-[1200px]" actionWidth="w-40"
    showBranchCard={false} featuredFullWidth={false} showRowEnd={false} mobileCards={false} />;
}
