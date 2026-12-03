"use client";
import { ListMetricCard } from "@/components/ui/list-metric-card";
import { LoadingOverlay } from "@/components/ui/loading-overlay";
import { useListState } from "@/lib/use-list-state";
import { compareTableValues, type TableSort } from "@/lib/table-values";
import { TableSortMenu } from "@/components/ui/table-sort-menu";
import { MemberMobileCard } from "./MemberMobileCard";
import { memberNameSortKey } from "@/lib/member-name";
import type { ReactNode } from "react";
import { TableFilters } from "@/components/ui/table-filters";

import { PageBranchFilter } from "@/components/ui/page-branch-filter";
import { usePortalBranch } from "@/components/portal-branch-context";
import { Pagination } from "@/components/ui/pagination";

import { MemberAvatar } from "@/components/ui/member-avatar";

import { SearchInput, TableToolbar } from "@/components/ui/table-toolbar";

import { useRouter } from "next/navigation";
import { useRef, useTransition } from "react";
import { MEMBER_PAGE_SIZE, memberListUrl, type MemberListFilters } from "./list-filters";

import { useMemo, useState, useEffect } from "react";
import { DisconnectMemberButton } from "./DisconnectMemberButton";
import { MemberArchiveControl } from "./MemberArchiveControl";
import {
  CircleCheckBig, CircleUserRound, UserCheck, UsersRound,
  ExternalLink,
  MailPlus,
  SearchX,
} from "lucide-react";
import Link from "@/components/ui/intent-link";

import { ClearFiltersButton } from "@/components/ui/clear-filters-button";
import { Select } from "@/components/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";

import { EmptyState } from "@/components/ui/empty-state";

import { StatusBadge } from "@/components/ui/status-badge";
import { TableActionButton } from "@/components/ui/table-action-button";
import { TableColumnFilter } from "@/components/ui/table-column-filter";
import { matchesMemberColumnFilter } from "./member-filters";

export type Member = {
  id: string;
  first_name: string;
  middle_name: string | null;
  last_name: string;
  member_status: string;
  account_status: string;
  profile_status: string;
  created_at: string;
  is_archived: boolean;
  departed_at?: string | null;

  church_branch:
  | {
    id: string;
    name: string;
  }
  | null;
};

type MembersTableProps = {
  members: Member[];
  paging?: {clientFiltering?: boolean; clientPagination?: boolean; total: number; sourceCount: number; filters: MemberListFilters; branches: {id:string;name:string}[]};
  canArchive: boolean;
  canLinkAccount: boolean;
};

export default function MembersTable({
  members,
  paging,
  canArchive,
  canLinkAccount,
  actions,
  introduction,
  showMetrics = false,
}: MembersTableProps & { actions?: ReactNode; introduction?: ReactNode; showMetrics?: boolean }) {
  const [search, setSearch] = useState(paging?.filters.search ?? "");
  const [memberStatusFilter, setMemberStatusFilter] = useState(paging?.filters.status ?? "all");
  const [accountStatusFilter, setAccountStatusFilter] = useState(paging?.filters.account ?? "all");
  const [profileStatusFilter, setProfileStatusFilter] = useState(paging?.filters.profile ?? "all");
  const portal = usePortalBranch();
  const branchOptions = paging?.branches ?? portal.branches;
  const [selectedBranch, setBranch] = useState(portal.branchId ? "all" : paging?.filters.branch ?? "all");
  const localBranch = portal.branchId ? "all" : selectedBranch;
  const branchFilter = portal.branchId ?? localBranch;
  const [archiveFilter, setArchiveFilter] = useState(paging?.filters.archive ?? "active");
  const [sortBy, setSortBy] = useState(paging?.filters.sort ?? "newest");
  const [currentPage, setCurrentPage] = useState(paging?.filters.page ?? 1);
  const itemsPerPage = MEMBER_PAGE_SIZE;
  const remotePagination = Boolean(paging && !paging.clientPagination);
  const localData = !paging || Boolean(paging.clientFiltering);
  const [columnSort, setColumnSort] = useListState("columnSort", "");
  const savedSort = /^(\d+)_(asc|desc)$/.exec(columnSort);
  const activeSort: TableSort | null = paging
    ? /^(name|account|profile)_/.test(sortBy) ? {column:sortBy.startsWith("name_")?0:sortBy.startsWith("account_")?1:2,direction:sortBy.endsWith("_desc")?"desc":"asc"} : null
    : savedSort && Number(savedSort[1]) <= 2 ? {column:Number(savedSort[1]),direction:savedSort[2] as "asc"|"desc"} : null;
  function changeSort(sort: TableSort | null) {
    setCurrentPage(1);
    if (paging) setSortBy(sort ? `${["name","account","profile"][sort.column]}_${sort.direction}` : "newest");
    else setColumnSort(sort ? `${sort.column}_${sort.direction}` : "");
  }

  const router = useRouter();
  const [refreshing, startTransition] = useTransition();
  const [waitingForSearch, setWaitingForSearch] = useState(false);
  const firstFilters = useRef(true);
  const controlsKey = JSON.stringify([search,memberStatusFilter,accountStatusFilter,profileStatusFilter,branchFilter,archiveFilter,sortBy]);
  const lastNavigation = useRef({ controlsKey, search });

  const queryKey = JSON.stringify([search,memberStatusFilter,accountStatusFilter,profileStatusFilter,branchFilter,archiveFilter,sortBy,remotePagination || paging?.clientFiltering ? currentPage : 1]);
  useEffect(() => {
    if (!paging) return;
    if (firstFilters.current) { firstFilters.current = false; return; }
    if (paging.clientFiltering) {
      const page = lastNavigation.current.controlsKey !== controlsKey ? 1 : currentPage;
      if (page !== currentPage) setCurrentPage(page);
      lastNavigation.current = { controlsKey, search };
      window.history.replaceState(null, "", memberListUrl({search, status: memberStatusFilter, account: accountStatusFilter, profile: profileStatusFilter, branch: branchFilter, archive: archiveFilter, sort: sortBy, page}));
      window.dispatchEvent(new Event("portal:list-state"));
      return;
    }

    // Reset the page before requesting changed filters; avoid an obsolete-page request.
    if (lastNavigation.current.controlsKey !== controlsKey && currentPage !== 1) {
      setCurrentPage(1);
      if (remotePagination) return;
    }
    const typing = lastNavigation.current.search !== search;
    lastNavigation.current = { controlsKey, search };
    const navigate = () => {
      setWaitingForSearch(false);
      startTransition(() => router.replace(memberListUrl({search, status: memberStatusFilter, account: accountStatusFilter, profile: profileStatusFilter, branch: branchFilter, archive: archiveFilter, sort: sortBy, page: remotePagination ? currentPage : 1}), {scroll:false}));
    };
    if (!typing) { navigate(); return; }
    setWaitingForSearch(true);
    const timeout = setTimeout(navigate, 250);
    return () => clearTimeout(timeout);
    // The stable filter key includes every control; server props must not retrigger navigation.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [queryKey, router]);



  const filteredMembers = useMemo(() => {
    if (!localData) return members;
    const words = search.trim().toLocaleLowerCase("en-PH").split(/\s+/).filter(Boolean);

    const filtered = members.filter((member) => {
      const fullName = [
        member.first_name,
        member.middle_name,
        member.last_name,
      ]
        .filter(Boolean)
        .join(" ")
        .toLowerCase();

      const searchable = [fullName, member.member_status, member.account_status, member.profile_status].join(" ").toLocaleLowerCase("en-PH");
      const matchesSearch = words.every(word => searchable.includes(word));

      const matchesMemberStatus = matchesMemberColumnFilter(member.member_status, memberStatusFilter);

      const matchesAccountStatus = matchesMemberColumnFilter(member.account_status, accountStatusFilter);

      const matchesProfileStatus = matchesMemberColumnFilter(member.profile_status, profileStatusFilter);
      const matchesArchive = archiveFilter === "all" ||
        (archiveFilter === "active" && !member.is_archived) ||
        (archiveFilter === "archived" && member.is_archived);

      return (
        (branchFilter === "all" || member.church_branch?.id === branchFilter) &&
        matchesSearch &&
        matchesMemberStatus &&
        matchesAccountStatus &&
        matchesProfileStatus &&
        matchesArchive
      );
    });

    return [...filtered].sort((a, b) => {
      const nameA = memberNameSortKey(`${a.first_name} ${a.middle_name ?? ""} ${a.last_name}`, a.last_name);

      const nameB = memberNameSortKey(`${b.first_name} ${b.middle_name ?? ""} ${b.last_name}`, b.last_name);

      switch (sortBy) {
        case "account_asc": case "account_desc":
          return compareTableValues(a.account_status,b.account_status) * (sortBy.endsWith("asc") ? 1 : -1);
        case "profile_asc": case "profile_desc":
          return compareTableValues(a.profile_status,b.profile_status) * (sortBy.endsWith("asc") ? 1 : -1);
        case "name_asc":
          return nameA.localeCompare(nameB);

        case "name_desc":
          return nameB.localeCompare(nameA);

        case "oldest":
          return (
            new Date(a.created_at).getTime() -
            new Date(b.created_at).getTime()
          );

        case "active_first":
          return a.member_status === b.member_status
            ? 0
            : a.member_status === "active"
              ? -1
              : 1;

        case "inactive_first":
          return a.member_status === b.member_status
            ? 0
            : a.member_status === "inactive"
              ? -1
              : 1;

        case "newest":
        default:
          return (
            new Date(b.created_at).getTime() -
            new Date(a.created_at).getTime()
          );
      }
    });
  }, [
    members,
    localData,
    search,
    memberStatusFilter,
    accountStatusFilter,
    profileStatusFilter,
    branchFilter,
    archiveFilter,
    sortBy,
  ]);


  const total = localData ? filteredMembers.length : paging!.total;
  const displayedPage = Math.min(currentPage, Math.max(1, Math.ceil(total / itemsPerPage)));
  const paginatedMembers = localData ? filteredMembers : members;
  const mobileMembers = useMemo(() => {
    if (!localData) return remotePagination ? members : members.slice((displayedPage-1)*itemsPerPage,displayedPage*itemsPerPage);
    const key = (member: Member) => activeSort?.column === 0 ? memberNameSortKey([member.first_name,member.middle_name,member.last_name].filter(Boolean).join(" "),member.last_name) : activeSort?.column === 1 ? member.account_status : member.profile_status;
    const rows = activeSort ? [...filteredMembers].sort((a,b)=>compareTableValues(key(a),key(b)) * (activeSort.direction === "asc" ? 1 : -1)) : filteredMembers;
    return rows.slice((displayedPage-1)*itemsPerPage,displayedPage*itemsPerPage);
  }, [localData,remotePagination,members,filteredMembers,currentPage,displayedPage,activeSort?.column,activeSort?.direction]); // eslint-disable-line react-hooks/exhaustive-deps


  const hasActions = canArchive || canLinkAccount;
  const hasClearableFilters = localBranch !== "all" || Boolean(
    archiveFilter !== "active" || search.trim() ||  memberStatusFilter !== "all" || accountStatusFilter !== "all" || profileStatusFilter !== "all",
  );

  function clearFilters() {
    setBranch("all");
    setSearch("");
    setMemberStatusFilter("all");
    setAccountStatusFilter("all");
    setProfileStatusFilter("all");
    setArchiveFilter("active");
  }

  useEffect(() => {
    if (paging) return;
    setCurrentPage(1);
  }, [
    search,
    memberStatusFilter,
    accountStatusFilter,
    profileStatusFilter,
    branchFilter,
    archiveFilter,
    sortBy,
    paging,
  ]);

  const listBusy = refreshing || waitingForSearch;
  return (
    <>
      {showMetrics && <div className="grid grid-cols-2 gap-3 lg:grid-cols-4" aria-label="Member totals">
        <ListMetricCard label="Total Members" value={filteredMembers.length} icon={<UsersRound />} featured />
        <ListMetricCard label="Active Members" value={filteredMembers.filter(member => member.member_status === "active").length} icon={<UserCheck />} />
        <ListMetricCard label="Connected" value={filteredMembers.filter(member => member.account_status === "connected").length} icon={<CircleCheckBig />} />
        <ListMetricCard label="Incomplete" value={filteredMembers.filter(member => member.profile_status === "incomplete").length} icon={<CircleUserRound />} />
      </div>}
      {introduction}
      <TableToolbar compact actions={actions}>
        <SearchInput
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Search members..."
          />



      <TableFilters activeCount={Number(localBranch !== "all") + [memberStatusFilter !== "all", accountStatusFilter !== "all", profileStatusFilter !== "all", archiveFilter !== "active"].filter(Boolean).length}><PageBranchFilter branches={branchOptions} value={localBranch} onChange={setBranch} /><TableColumnFilter label="Member Status" value={memberStatusFilter} onChange={setMemberStatusFilter} options={[{ value: "all", label: "All statuses" }, { value: "active", label: "Active" }, { value: "inactive", label: "Inactive" }]} />
<TableColumnFilter label="Account Status" value={accountStatusFilter} onChange={setAccountStatusFilter} options={[{ value: "all", label: "All statuses" }, { value: "connected", label: "Connected" }, { value: "invited", label: "Invited" }, { value: "no_account", label: "No Account" }]} />
<TableColumnFilter label="Profile Status" value={profileStatusFilter} onChange={setProfileStatusFilter} options={[{ value: "all", label: "All statuses" }, { value: "completed", label: "Completed" }, { value: "incomplete", label: "Incomplete" }]} />
<div className="grid gap-3">

          <label htmlFor="members-archive-filter" className="text-sm font-medium text-slate-700">Archive Status</label>
          <Select id="members-archive-filter" value={archiveFilter} onChange={(event) => setArchiveFilter(event.target.value)} className="w-full" aria-label="Filter by archive status">
            <option value="active">Active Members</option>
            <option value="archived">Archived Members</option>
            <option value="all">All Members</option>
          </Select>


        </div></TableFilters>
<TableSortMenu sort={activeSort} onChange={changeSort} columns={["Name", "Account Status", "Profile Status"]} />
{hasClearableFilters && <ClearFiltersButton onClick={clearFilters} iconOnlyOnMobile />}
</TableToolbar>

      <div className="relative min-h-40">
      {listBusy && <LoadingOverlay title="Updating members..." description="Refreshing the member list and counts. Please wait." />}
      <div aria-busy={listBusy || undefined} inert={listBusy} className={`space-y-4 transition-opacity ${listBusy ? "opacity-40" : ""}`}>
      <div className="mt-6">
        {(paging?.sourceCount ?? members.length) === 0 ? (
          <EmptyState
            icon={<SearchX className="h-5 w-5" />}
            title="No members found"
            description="There are no members in this branch and archive view."
          />
        ) : (
          <>
          <div className="space-y-2 sm:hidden" aria-label="Member cards">
            {mobileMembers.length ? mobileMembers.map(member => <MemberMobileCard key={member.id} member={member} canArchive={canArchive} canLinkAccount={canLinkAccount} returnTo={paging ? memberListUrl(paging.filters) : "/portal/members"} />) : <p role="status" className="py-4 text-center text-sm text-slate-500">No members match the current filters.</p>}
          </div>
          <div className="hidden sm:block">
          <Table pagination={remotePagination ? undefined : {page:displayedPage,pageSize:itemsPerPage}} serverSorted={!localData} sort={activeSort} onSortChange={changeSort} className="min-w-[850px]">
            <TableHeader>
              <TableRow>
                <TableHead>Name</TableHead>
                <TableHead>Account Status</TableHead>
                <TableHead>Profile Status</TableHead>

                {hasActions && (
                  <TableHead data-actions-column aria-label="Row actions" />
                )}
              </TableRow>
            </TableHeader>

            <TableBody>
              {filteredMembers.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={hasActions ? 4 : 3}>
                    <p role="status" className="py-3 text-center text-sm text-slate-500">
                      No members match the current filters.
                    </p>
                  </TableCell>
                </TableRow>
              ) : paginatedMembers.map((member) => {
                const fullName = [
                  member.first_name,
                  member.middle_name,
                  member.last_name,
                ]
                  .filter(Boolean)
                  .join(" ");

                return (
                  <TableRow key={member.id}>
                    <TableCell data-label="Member" data-sort-value={memberNameSortKey(fullName, member.last_name)}>
                      <div className="flex items-center gap-3">
                        <MemberAvatar firstName={member.first_name} lastName={member.last_name} status={member.member_status} />
                        <div className="min-w-0">
                      <Link
                        preserveContext href={`/portal/members/${member.id}?returnTo=${encodeURIComponent(paging ? memberListUrl(paging.filters) : "/portal/members")}`}
                        className="block w-full text-left font-medium text-[#203264] transition hover:text-[#365FA6] hover:underline"
                      >
                        <span className="flex w-full flex-col items-start gap-1 text-left"><span className="inline-flex items-center gap-1.5">{fullName}<ExternalLink className="h-3.5 w-3.5 shrink-0" aria-hidden="true" /></span>
                          {member.departed_at ? <StatusBadge variant="warning">Departed</StatusBadge> : member.is_archived && <StatusBadge variant="muted">Archived</StatusBadge>}
                        </span>
                      </Link>
                      {!portal.branchId && <p className="mt-1 text-xs text-slate-500">{member.church_branch?.name ?? "Not assigned"}</p>}
                        </div>
                      </div>
                    </TableCell>



                    <TableCell data-label="Account status">
                      <StatusBadge
                        variant={
                          member.account_status === "connected"
                            ? "success"
                            : member.account_status === "invited"
                              ? "warning"
                              : "muted"
                        }
                      >
                        {member.account_status === "connected"
                          ? "Connected"
                          : member.account_status === "invited"
                            ? "Invited"
                            : "No Account"}
                      </StatusBadge>
                    </TableCell>

                    <TableCell data-label="Profile status">
                      <StatusBadge
                        variant={
                          member.profile_status === "completed"
                            ? "success"
                            : "danger"
                        }
                      >
                        {member.profile_status === "completed"
                          ? "Completed"
                          : "Incomplete"}
                      </StatusBadge>
                    </TableCell>

                    {hasActions && (
                      <TableCell data-label="Actions">
                        <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
                          {!member.is_archived && canLinkAccount && (
                            member.account_status === "no_account" ? (
                              <TableActionButton
                                href={`/portal/members/invite?memberId=${member.id}&returnTo=${encodeURIComponent(paging ? memberListUrl(paging.filters) : "/portal/members")}`}
                                icon={<MailPlus />}
                              >
                                Connect email
                              </TableActionButton>
                            ) : (
                              <DisconnectMemberButton
                                memberId={member.id}
                                memberName={`${member.first_name} ${member.last_name}`}
                              />
                            )
                          )}

                          {canArchive && (
                            <MemberArchiveControl
                              memberId={member.id}
                              memberName={fullName}
                              archived={member.is_archived}
                              departed={Boolean(member.departed_at)}
                              compact
                            />
                          )}
                        </div>
                      </TableCell>
                    )}
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
          </div>
          </>
        )}
      </div>
      {total > 0 && (
        <Pagination label="Members pagination" page={displayedPage} pageSize={itemsPerPage} total={total} noun="members" onPageChange={page => {
          setCurrentPage(page);
          if (paging?.clientPagination && !paging.clientFiltering) {
            const url = memberListUrl({ ...paging.filters, page });
            window.history.replaceState(null, "", url);
            window.dispatchEvent(new Event("portal:list-state"));
          }
        }} />
      )}
      </div>
      </div>
    </>
  );
}
