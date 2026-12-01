import { Suspense } from "react";
import { redirect } from "next/navigation";
import { memberRecordsHref, type MemberHistoryTab } from "@/lib/member-history-navigation";

type Props = {
  params: Promise<{ memberId: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

async function MemberHistoryRedirect({ params, searchParams, tab }: Props & { tab: MemberHistoryTab }): Promise<never> {
  const [{ memberId }, query] = await Promise.all([params, searchParams]);
  redirect(memberRecordsHref(memberId, tab, query));
}

export function legacyMemberHistory(tab: MemberHistoryTab) {
  return function LegacyMemberHistoryPage(props: Props) {
    return <Suspense><MemberHistoryRedirect {...props} tab={tab} /></Suspense>;
  };
}
