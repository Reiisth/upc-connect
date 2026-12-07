import { Card, standardCardPadding } from "@/components/ui/card";
import { RecordsListSkeleton } from "@/components/ui/records-list-skeleton";
import { Skeleton } from "@/components/ui/skeleton";

const columns = [
  { label: "Service", heading: "w-16", cell: "w-40" },
  { label: "Type", heading: "w-12", cell: "w-24" },
];

export default function Loading() {
  return <RecordsListSkeleton label="attendance services" columns={columns}
    metricLabels={["w-32", "w-28", "w-24"]} pageSize={4} tableWidth="min-w-[500px]"
    showRowEnd={false} showPagination={false} afterMetrics={
      <Card className={`space-y-3 ${standardCardPadding}`}>
        <Skeleton className="h-5 w-36" />
        <Skeleton className="h-36 w-full rounded-xl" />
      </Card>
    } />;
}
