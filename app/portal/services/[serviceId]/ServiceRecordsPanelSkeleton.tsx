import { Card, CardContent, standardCardPadding } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";

export function ServiceRecordsPanelSkeleton({ contributions = false }: { contributions?: boolean }) {
  return <div className="space-y-3">
    <span role="status" className="sr-only">{contributions ? "Loading contributions" : "Loading attendance"}</span>
    <Card><CardContent className={`grid grid-cols-3 gap-3 ${standardCardPadding}`}>
      {[0, 1, 2].map(index => <div key={index} className="space-y-1.5">
        <Skeleton className="h-4 w-24 max-w-full" /><Skeleton className={contributions ? "h-8 w-24 max-w-full" : "h-8 w-12"} />
      </div>)}
    </CardContent></Card>
    <div className="flex flex-wrap justify-between gap-2">
      <Skeleton className="h-9 w-52 max-w-full rounded-2xl" />
      {!contributions && <Skeleton className="h-9 w-36 rounded-2xl" />}
    </div>
    <Card><CardContent className={`space-y-3 ${standardCardPadding}`}>
      <Skeleton className="h-4 w-28" />
      {[0, 1, 2].map(row => <div key={row} className={contributions ? "grid grid-cols-4 gap-3" : "grid grid-cols-2 gap-3"}>
        {(contributions ? [0, 1, 2, 3] : [0, 1]).map(column => <Skeleton key={column} className="h-4 w-28 max-w-full" />)}
      </div>)}
    </CardContent></Card>
  </div>;
}
