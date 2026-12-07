import "server-only";
import { HandCoins } from "lucide-react";
import { Card, CardContent, CardTitle, standardCardPadding } from "@/components/ui/card";
import { FadingScrollArea } from "@/components/ui/fading-scroll-area";
import type { createAdminClient } from "@/lib/supabase/admin";
import { contributorName, formatContributionAmount, formatContributionType, formatMemberName, type ContributorType } from "./types";

type RecentContribution = {
  id: string;
  amount: string | number;
  contribution_type: string;
  contributor_type: ContributorType;
  visitor_name: string | null;
  member: Parameters<typeof formatMemberName>[0] | null;
};

export async function loadRecentContributions(admin: ReturnType<typeof createAdminClient>, branchIds: string[], serviceId?: string) {
  const query = admin.from("financial_contributions")
    .select("id,amount,contribution_type,contributor_type,visitor_name,member:members(first_name,middle_name,last_name)")
    .in("church_branch_id", branchIds);
  if (serviceId) query.eq("service_id", serviceId);
  return query.order("created_at", { ascending: false }).order("id", { ascending: false }).limit(50)
    .overrideTypes<RecentContribution[], { merge: false }>();
}

export function RecentContributions({ recent, emptyMessage, naturalHeight = false }: {
  recent: Awaited<ReturnType<typeof loadRecentContributions>>;
  emptyMessage: string;
  naturalHeight?: boolean;
}) {
  return (
    <Card className={naturalHeight ? "flex lg:min-h-0 lg:max-h-full" : "lg:min-h-0"}>
      <CardContent className={`flex min-h-0 w-full flex-col lg:overflow-hidden ${naturalHeight ? "" : "lg:h-full"} ${standardCardPadding}`}>
        <CardTitle className="flex shrink-0 items-center gap-2 border-b border-slate-200 pb-2 text-base leading-6">
          <HandCoins className="size-4 text-[#365FA6]" aria-hidden="true" />
          <h2>Recent Contributions</h2>
        </CardTitle>
        {recent.error ? (
          <p role="status" className="pt-3 text-sm text-slate-600">Unable to load recent contributions.</p>
        ) : recent.data?.length ? (
          <FadingScrollArea label="Recent contributions">
            <ul className="divide-y divide-slate-100 px-4 sm:px-5">
              {recent.data.map(record => (
                <li key={record.id} className="flex items-start justify-between gap-3 py-3">
                  <div className="min-w-0">
                    <p className="break-words text-sm font-medium text-[#203264]">{contributorName({
                      contributorType: record.contributor_type,
                      visitorName: record.visitor_name,
                      memberName: record.member ? formatMemberName(record.member) : null,
                    })}</p>
                    <p className="text-xs text-slate-600">{formatContributionType(record.contribution_type)}</p>
                  </div>
                  <p className="shrink-0 text-right font-semibold tabular-nums text-[#203264]">{formatContributionAmount(record.amount)}</p>
                </li>
              ))}
            </ul>
          </FadingScrollArea>
        ) : <p className="pt-3 text-sm text-slate-600">{emptyMessage}</p>}
      </CardContent>
    </Card>
  );
}
