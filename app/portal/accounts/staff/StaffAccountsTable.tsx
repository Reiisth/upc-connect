"use client";
import { ListLoadingBoundary } from "@/components/ui/list-loading-boundary";
import { ListMetricCard } from "@/components/ui/list-metric-card";
import { useTableSort } from "@/components/ui/use-table-sort";
import { TableSortMenu } from "@/components/ui/table-sort-menu";
import type { ReactNode } from "react";
import { BranchCard } from "@/components/ui/branch-card";
import { TableFilters } from "@/components/ui/table-filters";

import { PageBranchFilter, usePageBranchFilter } from "@/components/ui/page-branch-filter";

import { SearchInput, TableToolbar } from "@/components/ui/table-toolbar";


import { useMemo, useState, useTransition } from "react";
import { UserRoundCog, KeyRound, Archive, ExternalLink, RotateCcw, SearchX } from "lucide-react";
import { useRouter } from "next/navigation";

import { ConfirmActionModal } from "@/components/ui/confirm-action-modal";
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

import {
  archiveStaffAccount,
  restoreStaffAccount,
} from "./actions";

export type StaffAccountStatus =
  | "active"
  | "invited"
  | "unconfirmed"
  | "banned"
  | "archived"
  | "deleted";

export type StaffBranch = {
  id: string;
  name: string;
  isActive: boolean;
};

export type StaffRoleSummary = {
  key: string;
  displayName: string;
};

export type StaffAccount = {
  canChangeAccount: boolean;
  id: string;
  displayName: string | null;
  email: string;
  roles: StaffRoleSummary[];
  branchAccess: StaffBranch[];
  hasAllBranchAccess: boolean;
  status: StaffAccountStatus;
  createdAt: string;
  lastSignInAt: string | null;
};

type StaffAccountsTableProps = {
  accounts: StaffAccount[];
  branches: StaffBranch[];
  canArchive: boolean;
  canRestore: boolean;
};

const statusLabels: Record<StaffAccountStatus, string> = {
  active: "Active",
  invited: "Invited",
  unconfirmed: "Unconfirmed",
  banned: "Banned",
  archived: "Archived",
  deleted: "Deleted",
};

const statusVariants: Record<
  StaffAccountStatus,
  "success" | "warning" | "danger" | "muted"
> = {
  active: "success",
  invited: "warning",
  unconfirmed: "warning",
  banned: "danger",
  archived: "muted",
  deleted: "danger",
};

const statusOptions: StaffAccountStatus[] = [
  "active",
  "invited",
  "unconfirmed",
  "banned",
  "archived",
  "deleted",
];

export default function StaffAccountsTable({
  accounts,
  branches,
  canArchive,
  canRestore,
  actions,
  introduction,
}: StaffAccountsTableProps & { actions?: ReactNode; introduction?: ReactNode }) {
  const router = useRouter();
  const [refreshing, startRefresh] = useTransition();
  const [search, setSearch] = useState("");
  const [roleFilter, setRoleFilter] = useState("all");
  const { branch: branchFilter, localBranch, setBranch } = usePageBranchFilter(branches);
  const [statusFilter, setStatusFilter] = useState("all");
  const [selectedAccount, setSelectedAccount] = useState<{
    account: StaffAccount;
    action: "archive" | "restore";
  } | null>(null);
  const [actionLoading, setActionLoading] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);

  const roleOptions = useMemo(
    () =>
      Array.from(
        new Map(
          accounts
            .flatMap((account) => account.roles)
            .map((role) => [role.key, role] as const),
        ).values(),
      ).sort((left, right) =>
        left.displayName.localeCompare(right.displayName),
      ),
    [accounts],
  );

  const filteredAccounts = useMemo(() => {
    const normalizedSearch = search.trim().toLowerCase();

    return accounts.filter((account) => {
      const matchesSearch =
        !normalizedSearch ||
        account.displayName?.toLowerCase().includes(normalizedSearch) ||
        account.email.toLowerCase().includes(normalizedSearch);

      const matchesRole =
        roleFilter === "all" ||
        account.roles.some((role) => role.key === roleFilter);

      const matchesBranch =
        branchFilter === "all" ||
        account.branchAccess.some(
          (branch) => branch.id === branchFilter,
        ) ||
        (account.hasAllBranchAccess &&
          branches.some(
            (branch) =>
              branch.id === branchFilter && branch.isActive,
          ));

      const matchesStatus =
        statusFilter === "all" || account.status === statusFilter;

      return (
        Boolean(matchesSearch) &&
        matchesRole &&
        matchesBranch &&
        matchesStatus
      );
    });
  }, [accounts, branches, search, roleFilter, branchFilter, statusFilter]);

  const hasFilters = localBranch !== "all" ||
    search.trim() !== "" ||
    roleFilter !== "all" ||

    statusFilter !== "all";

  function clearFilters() {
    setBranch("all");
    setSearch("");
    setRoleFilter("all");
    setStatusFilter("all");
  }

  function selectAccountAction(
    account: StaffAccount,
    action: "archive" | "restore",
  ) {
    setActionError(null);
    setSelectedAccount({ account, action });
  }

  async function handleAccountAction() {
    if (!selectedAccount) return;

    setActionError(null);
    setActionLoading(true);

    try {
      if (selectedAccount.action === "archive") {
        await archiveStaffAccount(selectedAccount.account.id);
      } else {
        await restoreStaffAccount(selectedAccount.account.id);
      }

      startRefresh(() => router.refresh());
      setSelectedAccount(null);
    } catch (error) {
      setActionError(getErrorMessage(error));
    } finally {
      setActionLoading(false);
    }
  }

  const columnLabels = ["Staff","Email","Roles","Branch Access","Status","Last Sign-in","Created","Actions"];
  const tableSort = useTableSort(columnLabels);
  return (
    <div className="space-y-4">
      <BranchCard />
      <ListLoadingBoundary busy={actionLoading || refreshing} title="Updating staff accounts...">
      {introduction}
      <div className="grid grid-cols-2 gap-3">
        <ListMetricCard label="Staff Accounts" value={filteredAccounts.length} icon={<UserRoundCog className="h-4 w-4" />} featured />

        <ListMetricCard label="Assigned Roles" value={filteredAccounts.reduce((total, account) => total + account.roles.length, 0)} icon={<KeyRound className="h-4 w-4" />} />
      </div>


      <TableToolbar actions={actions}>
        <SearchInput
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Search by staff name or email..."
            aria-label="Search staff accounts"
          />


      <TableFilters activeCount={Number(localBranch !== "all") + [roleFilter !== "all", statusFilter !== "all"].filter(Boolean).length}><PageBranchFilter branches={branches} value={localBranch} onChange={value => { setBranch(value);  }} /><TableColumnFilter label="Role" value={roleFilter} onChange={setRoleFilter} options={[{ value: "all", label: "All roles" }, ...roleOptions.map((role) => ({ value: role.key, label: role.displayName }))]} />
<TableColumnFilter label="Account Status" value={statusFilter} onChange={setStatusFilter} options={[{ value: "all", label: "All statuses" }, ...statusOptions.map((status) => ({ value: status, label: statusLabels[status] }))]} /></TableFilters>
<TableSortMenu sort={tableSort.sort} onChange={tableSort.onChange} columns={columnLabels.filter(label => label !== "Actions")} label="Sort staff accounts" />
{hasFilters && <ClearFiltersButton onClick={clearFilters} />}
</TableToolbar>

      {accounts.length === 0 ? (
        <EmptyState
          icon={<SearchX className="h-5 w-5" />}
          title={
            hasFilters
              ? "No matching staff accounts"
              : "No staff accounts found"
          }
          description={
            hasFilters
              ? "No staff accounts match your current search or filters. Try adjusting them."
              : "Staff accounts will appear here once staff roles are assigned."
          }
        />
      ) : (
        <Table  className="min-w-[1200px]" sort={tableSort.sort} onSortChange={tableSort.onChange} mobileLabels={columnLabels} mobileSortInToolbar>
          <TableHeader>
            <TableRow>
              <TableHead>Staff</TableHead>
              <TableHead>Email</TableHead>
              <TableHead>Roles</TableHead>
              <TableHead><div className="flex items-center gap-1">Branch Access</div></TableHead>
              <TableHead>Status</TableHead>
              <TableHead>Last Sign-in</TableHead>
              <TableHead>Created</TableHead>
              <TableHead data-actions-column aria-label="Row actions" />
            </TableRow>
          </TableHeader>

          <TableBody>
            {filteredAccounts.length === 0 ? (
              <TableRow><TableCell colSpan={8}><p role="status" className="py-3 text-center text-sm text-slate-500">No staff accounts match the current filters.</p></TableCell></TableRow>
            ) : filteredAccounts.map((account) => (
              <TableRow key={account.id} mobile={{title:account.displayName ?? "Unnamed Staff",avatarName:account.displayName ?? undefined,subtitle:account.email,href:`/portal/accounts/staff/${account.id}`,linkLabel:"View Account"}}>
                <TableCell data-sort-value={account.displayName ?? "Unnamed Staff"}>
                  <TableActionButton
                    href={`/portal/accounts/staff/${account.id}`}
                    icon={<ExternalLink />}
                  >
                    {account.displayName ?? "Unnamed Staff"}
                  </TableActionButton>
                </TableCell>

                <TableCell className="whitespace-nowrap">
                  {account.email}
                </TableCell>

                <TableCell>
                  <div className="flex flex-wrap gap-2">
                    {account.roles.map((role) => (
                      <StatusBadge key={role.key} variant="info">
                        {role.displayName}
                      </StatusBadge>
                    ))}
                  </div>
                </TableCell>

                <TableCell>
                  {account.hasAllBranchAccess ? (
                    <StatusBadge variant="info">
                      All active branches
                    </StatusBadge>
                  ) : account.branchAccess.length > 0 ? (
                    <div className="flex flex-wrap gap-2">
                      {account.branchAccess.map((branch) => (
                        <StatusBadge
                          key={branch.id}
                          variant={branch.isActive ? "info" : "muted"}
                        >
                          {branch.name}
                          {!branch.isActive ? " (Inactive)" : ""}
                        </StatusBadge>
                      ))}
                    </div>
                  ) : (
                    <StatusBadge variant="muted">
                      No branches assigned
                    </StatusBadge>
                  )}
                </TableCell>

                <TableCell>
                  <StatusBadge variant={statusVariants[account.status]}>
                    {statusLabels[account.status]}
                  </StatusBadge>
                </TableCell>

                <TableCell className="whitespace-nowrap text-slate-600">
                  {formatDate(account.lastSignInAt)}
                </TableCell>

                <TableCell className="whitespace-nowrap text-slate-600">
                  {formatDate(account.createdAt)}
                </TableCell>

                <TableCell data-label="Actions">
                  {account.status === "archived" && canRestore && account.canChangeAccount ? (
                    <TableActionButton
                      type="button"
                      variant="success"
                      icon={<RotateCcw />}
                      onClick={() =>
                        selectAccountAction(account, "restore")
                      }
                    >
                      Restore
                    </TableActionButton>
                  ) : account.status === "deleted" || !canArchive || !account.canChangeAccount ? (
                    <span className="text-sm text-slate-400">
                      Unavailable
                    </span>
                  ) : (
                    <TableActionButton
                      type="button"
                      variant="danger"
                      icon={<Archive />}
                      onClick={() =>
                        selectAccountAction(account, "archive")
                      }
                    >
                      Archive
                    </TableActionButton>
                  )}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      )}

      <ConfirmActionModal
        open={selectedAccount !== null}
        title={
          selectedAccount?.action === "archive"
            ? "Archive staff account?"
            : "Restore staff account?"
        }
        description={getActionDescription(
          selectedAccount,
          actionError,
        )}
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
            setActionError(null);
          }
        }}
      />
    </ListLoadingBoundary>
    </div>
  );
}

function getActionDescription(
  selectedAccount: {
    account: StaffAccount;
    action: "archive" | "restore";
  } | null,
  actionError: string | null,
) {
  if (!selectedAccount) return "";

  const { account, action } = selectedAccount;
  const accountLabel = account.displayName ?? account.email;
  const description =
    action === "archive"
      ? `Archive ${accountLabel}? The Auth account, roles, branch assignments, and historical records will be preserved.`
      : `Restore ${accountLabel}? The existing roles and branch assignments will be preserved.`;

  return actionError
    ? `${description} Error: ${actionError}`
    : description;
}

function getErrorMessage(error: unknown) {
  return error instanceof Error && error.message
    ? error.message
    : "The account action could not be completed.";
}

function formatDate(value: string | null) {
  if (!value) return "—";

  return new Date(value).toLocaleDateString("en-PH", {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}
