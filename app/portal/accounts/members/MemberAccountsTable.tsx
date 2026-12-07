"use client";
import { ListLoadingBoundary } from "@/components/ui/list-loading-boundary";
import { AccountListBadge } from "../AccountListBadge";
import { Pagination } from "@/components/ui/pagination";
import { ListMetricCard } from "@/components/ui/list-metric-card";
import { useTableSort } from "@/components/ui/use-table-sort";
import { TableSortMenu } from "@/components/ui/table-sort-menu";
import { memberNameSortKey } from "@/lib/member-name";
import type { ReactNode } from "react";
import { TableFilters } from "@/components/ui/table-filters";

import { useListState } from "@/lib/use-list-state";

import { SearchInput, TableToolbar } from "@/components/ui/table-toolbar";


import Link from "@/components/ui/intent-link";
import { useEffect, useMemo, useState } from "react";
import { UserRoundCog, UsersRound, Archive, ExternalLink, RotateCcw, SearchX, UserPlus } from "lucide-react";

import { ConfirmActionModal } from "@/components/ui/confirm-action-modal";

import {
  archiveMemberAccount,
  restoreMemberAccount,
} from "./actions";

import { EmptyState } from "@/components/ui/empty-state";

import { ClearFiltersButton } from "@/components/ui/clear-filters-button";
import { StatusBadge } from "@/components/ui/status-badge";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { TableActionButton } from "@/components/ui/table-action-button";
import { TableColumnFilter } from "@/components/ui/table-column-filter";
import { PageBranchFilter, usePageBranchFilter } from "@/components/ui/page-branch-filter";

const PAGE_SIZE = 10;

type Account = {
  canChangeAccount: boolean;
  userId: string;
  email: string;
  members: string[];
  memberSortNames?: string[];
  branchIds?: string[];
  archivedAt: string | null;
};

type MemberAccountsTableProps = {
  accounts: Account[];
  canArchive: boolean;
  canRestore: boolean;
  canLinkAccount: boolean;
};

export default function MemberAccountsTable({
  accounts,
  canArchive,
  canRestore,
  canLinkAccount,
  actions,
}: MemberAccountsTableProps & { actions?: ReactNode }) {
  const [page, setPage] = useListState("page", 1);
  const [search, setSearch] = useListState("search", "");
  const [memberCountFilter, setMemberCountFilter] = useListState("memberCountFilter", "all");
  const [sortBy, setSortBy] = useListState("sortBy", "email-asc");
  const [statusFilter, setStatusFilter] = useListState("statusFilter", "active");
  const { localBranch, setBranch } = usePageBranchFilter();
  const [selectedAccount, setSelectedAccount] = useState<{
    account: Account;
    action: "archive" | "restore";
  } | null>(null);

  const [displayedAccounts, setDisplayedAccounts] = useState(accounts);
  const [actionLoading, setActionLoading] = useState(false);

  useEffect(() => {
    setDisplayedAccounts(accounts);
  }, [accounts]);

  const filteredAccounts = useMemo(() => {
    const normalizedSearch = search.trim().toLowerCase();

    return displayedAccounts.filter((account) => {
      const matchesSearch =
        !normalizedSearch ||
        account.email.toLowerCase().includes(normalizedSearch) ||
        account.members.some((member) =>
          member.toLowerCase().includes(normalizedSearch),
        );

      const matchesMemberCount =
        memberCountFilter === "all" ||
        (memberCountFilter === "single" &&
          account.members.length === 1) ||
        (memberCountFilter === "multiple" &&
          account.members.length > 1);

      const matchesStatus =
        statusFilter === "all" ||
        (statusFilter === "active" && !account.archivedAt) ||
        (statusFilter === "archived" && !!account.archivedAt);

      return matchesSearch && matchesMemberCount && matchesStatus && (localBranch === "all" || account.branchIds?.includes(localBranch));
    }).sort((a, b) => {
      const emailOrder = a.email.localeCompare(b.email, "en", { sensitivity: "base", numeric: true });
      if (sortBy === "email-desc") return -emailOrder || a.userId.localeCompare(b.userId);
      if (sortBy === "members-desc") return b.members.length - a.members.length || emailOrder || a.userId.localeCompare(b.userId);
      if (sortBy === "members-asc") return a.members.length - b.members.length || emailOrder || a.userId.localeCompare(b.userId);
      return emailOrder || a.userId.localeCompare(b.userId);
    });
  }, [displayedAccounts, search, memberCountFilter, statusFilter, sortBy, localBranch]);

  async function handleAccountAction() {
    if (!selectedAccount) return;

    setActionLoading(true);

    try {
      const { account, action } = selectedAccount;

      if (action === "archive") {
        await archiveMemberAccount(account.userId);

        setDisplayedAccounts((current) =>
          current.map((item) =>
            item.userId === account.userId
              ? {
                ...item,
                archivedAt: new Date().toISOString(),
              }
              : item,
          ),
        );
      } else {
        await restoreMemberAccount(account.userId);

        setDisplayedAccounts((current) =>
          current.map((item) =>
            item.userId === account.userId
              ? {
                ...item,
                archivedAt: null,
              }
              : item,
          ),
        );
      }

      setSelectedAccount(null);
    } finally {
      setActionLoading(false);
    }
  }
  const hasFilters = localBranch !== "all" ||
    search.trim() !== "" ||
    memberCountFilter !== "all" ||
    statusFilter !== "active";
  const hasClearableFilters = hasFilters || sortBy !== "email-asc";

  function clearFilters() {
    setPage(1);
    setBranch("all");
    setSearch("");
    setMemberCountFilter("all");
    setStatusFilter("active");
    setSortBy("email-asc");
  }

  const columnLabels = ["Email","Linked Members","Count","Actions"];
  const tableSort = useTableSort(columnLabels, () => setPage(1));
  const currentPage = Math.min(page, Math.max(1, Math.ceil(filteredAccounts.length / PAGE_SIZE)));
  return (
    <div className="space-y-4">
      <ListLoadingBoundary busy={actionLoading} title="Updating member accounts...">
      {/* SUMMARY */}
      <div className="grid grid-cols-2 gap-3">
        <ListMetricCard label="Member Accounts" value={filteredAccounts.length} icon={<UserRoundCog className="h-4 w-4" />} featured />

        <ListMetricCard label="Linked Members" value={filteredAccounts.reduce((total, account) => total + account.members.length, 0)} icon={<UsersRound className="h-4 w-4" />} />
      </div>


      <TableToolbar actions={actions}>
        <SearchInput
            value={search}
            onChange={(event) => { setSearch(event.target.value); setPage(1); }}
            aria-label="Search member accounts"
            placeholder="Search by email or member name..."
          />



      <TableFilters activeCount={[localBranch !== "all", statusFilter !== "active", memberCountFilter !== "all"].filter(Boolean).length}><PageBranchFilter value={localBranch} onChange={value => { setBranch(value); setPage(1); }} /><TableColumnFilter label="Account Status" value={statusFilter} onChange={value => { setStatusFilter(value); setPage(1); }} options={[{ value: "active", label: "Active" }, { value: "archived", label: "Archived" }, { value: "all", label: "All statuses" }]} />
<TableColumnFilter label="Linked Member Count" value={memberCountFilter} onChange={value => { setMemberCountFilter(value); setPage(1); }} options={[{ value: "all", label: "All accounts" }, { value: "single", label: "1 linked member" }, { value: "multiple", label: "Multiple linked members" }]} /></TableFilters>
<TableSortMenu sort={tableSort.sort} onChange={tableSort.onChange} columns={columnLabels.filter(label => label !== "Actions")} label="Sort member accounts" />
{hasClearableFilters && <ClearFiltersButton onClick={clearFilters} />}
</TableToolbar>

      {displayedAccounts.length === 0 ? (
        <EmptyState
          icon={<SearchX className="h-5 w-5" />}
          title={
            hasFilters
              ? "No matching accounts"
              : "No member accounts found"
          }
          description={
            hasFilters
              ? "No accounts match your current search or filters. Try adjusting them."
              : "There are currently no member accounts to display."
          }
        />
      ) : (
        <Table pagination={{ page: currentPage, pageSize: PAGE_SIZE }} mobileCards className="min-w-[760px]" sort={tableSort.sort} onSortChange={tableSort.onChange} mobileLabels={columnLabels} mobileSortInToolbar>
          <TableHeader>
            <TableRow>
              <TableHead>Email</TableHead>
              <TableHead>Linked Members</TableHead>
              <TableHead>Count</TableHead>
              <TableHead data-actions-column aria-label="Row actions" />
            </TableRow>
          </TableHeader>

          <TableBody>
            {filteredAccounts.length === 0 ? (
              <TableRow><TableCell colSpan={4}><p role="status" className="py-3 text-center text-sm text-slate-500">No accounts match the current filters.</p></TableCell></TableRow>
            ) : filteredAccounts.map((account) => (
              <TableRow key={account.userId} mobile={{title:account.email,subtitle:`${account.members.length} linked members`,meta:<StatusBadge variant={account.archivedAt ? "muted" : "success"}>{account.archivedAt ? "Archived" : "Active"}</StatusBadge>,href:`/portal/accounts/${account.userId}`,linkLabel:"View Account"}}>
                <TableCell data-label="Account" data-sort-value={account.email}>
                  <div className="flex items-center gap-2">
                    <StatusBadge variant={account.archivedAt ? "muted" : "success"}>{account.archivedAt ? "Archived" : "Active"}</StatusBadge>
                    <Link preserveContext href={`/portal/accounts/${account.userId}`} className="inline-flex items-center gap-1.5 font-medium text-[#203264] hover:underline focus-visible:underline">
                      {account.email}<ExternalLink className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    </Link>
                  </div>
                </TableCell>

                <TableCell data-sort-value={(account.memberSortNames ?? account.members.map(name => memberNameSortKey(name))).slice().sort().join("; ")} data-label="Linked members">
                  <AccountListBadge items={account.members} label="Linked members" />
                </TableCell>

                <TableCell data-label="Count">
                  <StatusBadge variant="muted">
                    {account.members.length}
                  </StatusBadge>
                </TableCell>


                <TableCell data-label="Actions">
                  <div className="flex items-center gap-3">
                    {account.archivedAt && canRestore && account.canChangeAccount ? (
                      <TableActionButton
                        type="button"
                        variant="success"
                        icon={<RotateCcw />}
                        onClick={() =>
                          setSelectedAccount({
                            account,
                            action: "restore",
                          })
                        }
                      >
                        Restore
                      </TableActionButton>
                    ) : !account.archivedAt && canArchive && account.canChangeAccount ? (
                      <TableActionButton
                        type="button"
                        variant="danger"
                        icon={<Archive />}
                        onClick={() =>
                          setSelectedAccount({
                            account,
                            action: "archive",
                          })
                        }
                      >
                        Archive
                      </TableActionButton>
                    ) : null}
                    {!account.archivedAt && canLinkAccount && (
                      <TableActionButton
                        href={`/portal/members/invite?email=${encodeURIComponent(
                          account.email,
                        )}&returnTo=/portal/accounts/members`}
                        icon={<UserPlus />}
                      >
                        Link members
                      </TableActionButton>
                    )}
                  </div>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      )}
      {filteredAccounts.length > 0 && (
        <Pagination label="Member accounts pagination" page={currentPage} pageSize={PAGE_SIZE}
          total={filteredAccounts.length} noun="member accounts" onPageChange={setPage} />
      )}

      <ConfirmActionModal
        open={selectedAccount !== null}
        title={
          selectedAccount?.action === "archive"
            ? "Archive member account?"
            : "Restore member account?"
        }
        description={
          selectedAccount?.action === "archive"
            ? `Archive ${selectedAccount.account.email}? The account and its linked records will be preserved.`
            : `Restore ${selectedAccount?.account.email}? The account will return to the active accounts list.`
        }
        confirmLabel={
          selectedAccount?.action === "archive"
            ? "Archive Account"
            : "Restore Account"
        }
        variant={
          selectedAccount?.action === "archive"
            ? "danger"
            : "default"
        }
        loading={actionLoading}
        onConfirm={handleAccountAction}
        onClose={() => {
          if (!actionLoading) {
            setSelectedAccount(null);
          }
        }}
      />
    </ListLoadingBoundary>
    </div>
  );
}
