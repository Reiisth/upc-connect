import { HandCoins } from "lucide-react";
import { EmptyState } from "@/components/ui/empty-state";
import { Button } from "@/components/ui/button";
import Link from "@/components/ui/intent-link";
import { Pagination } from "@/components/ui/pagination";
import { Table, TableBody, TableCell, TableHeader, TableRow } from "@/components/ui/table";
import type { createAdminClient } from "@/lib/supabase/admin";
import { readAllPages } from "@/lib/supabase/read-all-pages";
import { formatServiceDate } from "@/lib/service-formatting";
import { contributionAmountToCents, formatContributionAmount, formatContributionType } from "../../contributions/types";
import { ServiceRecordsSearch, ServiceRecordsSummary } from "./ServiceRecordsLayout";

type Contribution = {
  id: string;
  amount: string | number;
  contribution_date: string;
  contribution_type: string;
  contributor_type: string;
  visitor_name: string | null;
  member: { first_name: string | null; middle_name: string | null; last_name: string | null } | null;
};
const pageSize = 10;

function contributorName(record: Contribution) {
  if (record.contributor_type === "anonymous") return "Anonymous";
  if (record.contributor_type === "visitor") return record.visitor_name || "Unknown visitor";
  const member = record.member;
  return [member?.first_name, member?.middle_name, member?.last_name].filter(Boolean).join(" ") || "Unknown member";
}

function formatTotal(cents: bigint) {
  const whole = (cents / BigInt(100)).toLocaleString("en-PH");
  const fractional = (cents % BigInt(100)).toString().padStart(2, "0");
  return `₱${whole}.${fractional}`;
}

export async function ServiceContributions({ admin, serviceId, branchId, page, search = "", detailPath, returnTo, clearHref, hrefForPage, canRecord }: {
  admin: ReturnType<typeof createAdminClient>;
  serviceId: string;
  branchId: string;
  page: number;
  search?: string;
  detailPath: string;
  returnTo?: string;
  clearHref: string;
  canRecord: boolean;
  hrefForPage: (page: number) => string;
}) {
  const records = await readAllPages((from, to) => admin.from("financial_contributions")
    .select("id,amount,contribution_date,contribution_type,contributor_type,visitor_name,member:members(first_name,middle_name,last_name)")
    .eq("service_id", serviceId).eq("church_branch_id", branchId)
    .order("contribution_date", { ascending: false }).order("id")
    .range(from, to).overrideTypes<Contribution[], { merge: false }>());

  const totals = { total: BigInt(0), tithe: BigInt(0), love_offering: BigInt(0) };
  for (const record of records) {
    const cents = BigInt(contributionAmountToCents(record.amount));
    totals.total += cents;
    if (record.contribution_type === "tithe" || record.contribution_type === "love_offering") totals[record.contribution_type] += cents;
  }

  const terms = search.toLocaleLowerCase("en-PH").split(/\s+/).filter(Boolean);
  const matches = records.map(record => ({ ...record, contributor: contributorName(record) })).filter(record =>
    terms.every(term => record.contributor.toLocaleLowerCase("en-PH").includes(term)));
  const requested = Number.isSafeInteger(page) && page > 0 ? page : 1;
  const current = Math.min(requested, Math.max(1, Math.ceil(matches.length / pageSize)));
  const visible = matches.slice((current - 1) * pageSize, current * pageSize);

  return <div className="space-y-3">
    <ServiceRecordsSummary metrics={[
      { label: "Total contributions", value: formatTotal(totals.total) },
      { label: "Tithes", value: formatTotal(totals.tithe) },
      { label: "Love offerings", value: formatTotal(totals.love_offering) },
    ]} />
    <ServiceRecordsSearch tab="contributions" search={search} detailPath={detailPath} returnTo={returnTo}
      clearHref={clearHref} label="Search contributors" placeholder="Search contributors..."
      actions={canRecord && <Button size="sm" asChild>
        <Link preserveContext href={`${detailPath}/contributions`}><HandCoins aria-hidden="true" />Record Contributions</Link>
      </Button>} />
    {visible.length ? <>
      <Table aria-label="Service contributions" className="min-w-[480px] [&_td]:py-2">
        <TableHeader><TableRow>
          <th scope="col" className="sticky left-0 z-10 bg-slate-50 px-4 py-2 text-left text-xs font-semibold uppercase tracking-wide text-slate-500">Contributor</th>
          <th scope="col" className="bg-slate-50 px-4 py-2 text-left text-xs font-semibold uppercase tracking-wide text-slate-500">Type</th>
          <th scope="col" className="bg-slate-50 px-4 py-2 text-left text-xs font-semibold uppercase tracking-wide text-slate-500">Date</th>
          <th scope="col" className="bg-slate-50 px-4 py-2 text-right text-xs font-semibold uppercase tracking-wide text-slate-500">Amount</th>
        </TableRow></TableHeader>
        <TableBody>{visible.map(record => <TableRow key={record.id}>
          <TableCell>{record.contributor}</TableCell>
          <TableCell>{formatContributionType(record.contribution_type)}</TableCell>
          <TableCell className="whitespace-nowrap tabular-nums">{formatServiceDate(record.contribution_date)}</TableCell>
          <TableCell className="whitespace-nowrap text-right font-semibold tabular-nums text-[#203264]">{formatContributionAmount(record.amount)}</TableCell>
        </TableRow>)}</TableBody>
      </Table>
      <Pagination page={current} pageSize={pageSize} total={matches.length} label="Service contributions pages" noun="contributions" hrefForPage={hrefForPage} />
    </> : <EmptyState icon={<HandCoins className="size-5" />}
      title={search ? "No matching contributors" : "No contributions linked to this service"} />}
  </div>;
}
