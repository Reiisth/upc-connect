import { Suspense } from "react";
import { notFound } from "next/navigation";
import { ExternalLink, ShieldCheck, UsersRound } from "lucide-react";
import { AccountListBadge } from "@/app/portal/accounts/AccountListBadge";
import { BranchCard } from "@/components/ui/branch-card";
import { EmptyState } from "@/components/ui/empty-state";
import Link from "@/components/ui/intent-link";
import { MemberAvatar } from "@/components/ui/member-avatar";
import { PageContainer } from "@/components/ui/page-container";
import { PageHeader } from "@/components/ui/page-header";
import { Pagination } from "@/components/ui/pagination";
import { StatusBadge } from "@/components/ui/status-badge";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { loadRoleAssignments, requireRoleAssignmentsAccess } from "../../assignments";
import Loading from "./loading";

const PAGE_SIZE = 10;
type Props = { params: Promise<{ roleId: string }>; searchParams: Promise<{ page?: string; sort?: string }> };

export default function RoleAssignmentsPage(props: Props) {
  return <Suspense fallback={<Loading />}><Content {...props} /></Suspense>;
}

async function Content({ params, searchParams }: Props) {
  const [{ roleId }, query, access] = await Promise.all([params, searchParams, requireRoleAssignmentsAccess()]);
  if (!/^[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}$/i.test(roleId)) notFound();
  const { role, accounts } = await loadRoleAssignments(access, roleId);
  const path = `/portal/administration/roles/${roleId}/members`;
  const requestedPage = Number(query.page);
  const page = Number.isSafeInteger(requestedPage)
    ? Math.max(1, Math.min(requestedPage, Math.ceil(accounts.length / PAGE_SIZE))) : 1;
  const keys = ["name", "members"];
  const sort = /^(name|members)_(asc|desc)$/.test(query.sort ?? "") ? query.sort! : "";
  const [column, direction] = (sort || "name_asc").split("_");
  const value = (account: (typeof accounts)[number]) => column === "members" ? account.members.join(", ") : account.name;
  accounts.sort((left, right) => (direction === "desc" ? -1 : 1) * value(left).localeCompare(value(right)) || left.id.localeCompare(right.id));
  const current = accounts.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);

  return (
    <PageContainer>
      <PageHeader inTopBar title="Role Assignments" backHref="/portal/administration/roles" backLabel="Back to Roles & Permissions" />
      <BranchCard context={
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex min-w-0 items-center gap-3">
            <ShieldCheck className="size-7 shrink-0 text-[#365FA6] sm:size-8" aria-hidden="true" />
            <div className="min-w-0">
              <h2 className="break-words font-body text-2xl font-semibold text-[#203264]">{role.display_name ?? role.name ?? role.key}</h2>
              <p className="text-sm text-slate-600">{accounts.length.toLocaleString("en-PH")} assigned {accounts.length === 1 ? "account" : "accounts"} in scope</p>
            </div>
          </div>
          <StatusBadge variant={role.is_active ? "success" : "muted"}>{role.is_active ? "Active role" : "Inactive role"}</StatusBadge>
        </div>
      } />
      {current.length > 0 ? (
        <>
          <Table serverSort={{ keys, value: sort }} mobileCards mobileLabels={["Account", "Linked Members"]}>
            <TableHeader>
              <TableRow>
                <TableHead>Account</TableHead>
                <TableHead aria-label="Linked Members"><span>Linked Members</span></TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {current.map(account => {
                const href = role.is_staff ? `/portal/accounts/staff/${account.id}` : `/portal/accounts/${account.id}`;
                return (
                  <TableRow key={account.id} mobile={{ title: account.name, titleHref: href, avatarName: account.name }}>
                    <TableCell data-label="Account">
                      <div className="flex items-center gap-2.5">
                        <MemberAvatar name={account.name} status={undefined} showStatus={false} className="size-8" />
                        <Link preserveContext href={href} className="inline-flex items-center gap-1.5 font-medium text-[#203264] hover:underline">
                          {account.name}<ExternalLink className="size-3.5 shrink-0" aria-hidden="true" />
                        </Link>
                      </div>
                    </TableCell>
                    <TableCell data-label="Linked Members"><AccountListBadge items={account.members} label="Linked members" /></TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
          <Pagination label="Role assignments pagination" page={page} pageSize={PAGE_SIZE} total={accounts.length}
            noun="assigned accounts" hrefForPage={next => `${path}?${new URLSearchParams({ page: String(next), ...(sort && { sort }) })}`} />
        </>
      ) : <EmptyState icon={<UsersRound className="size-5" />} title="No assigned accounts in scope" />}
    </PageContainer>
  );
}
