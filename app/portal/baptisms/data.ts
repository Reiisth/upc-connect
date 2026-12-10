import "server-only";

import { createAdminClient } from "@/lib/supabase/admin";
import { readAllPages, readIdBatches } from "@/lib/supabase/read-all-pages";

import {
  getAccessibleActiveBranches,
} from "../services/access";
import type { BaptismAccess } from "./access";
import type {
  BaptismBranch,
  BaptismMemberOption,
  BaptismRecord,
  BaptismType,
} from "./types";
import { formatMemberName } from "./types";

type BaptismRow = {
  id: string;
  member_id: string;
  baptism_type: string;
  baptism_date: string | null;
  church_branch_id: string;
  officiated_by: string | null;
  location: string | null;
  recorded_by: string | null;
  notes: string | null;
};

type MemberRow = {
  id: string;
  first_name: string | null;
  middle_name: string | null;
  last_name: string | null;
  member_status: string | null;
  is_archived: boolean;
  church_branch_id: string | null;
};

type ProfileRow = {
  id: string;
  display_name: string | null;
};

export type BaptismEditRecord = {
  id: string;
  memberId: string;
  baptismType: BaptismType;
  baptismDate: string | null;
  churchBranchId: string;
  officiatedBy: string | null;
  location: string | null;
  recordedBy: string | null;
  notes: string | null;
};

export async function loadBaptismOptions(
  access: BaptismAccess,
  admin: ReturnType<typeof createAdminClient>,
  allowedTypes: readonly BaptismType[],
) {
  const branches = await getAccessibleActiveBranches(
    access,
    admin,
  );
  const branchIds = branches.map((branch) => branch.id);

  if (branchIds.length === 0) {
    return {
      branches: [] as BaptismBranch[],
      members: [] as BaptismMemberOption[],
    };
  }

  const members = await readAllPages((from, to) => admin
    .from("members")
    .select(
      "id, first_name, middle_name, last_name, member_status, is_archived, church_branch_id, baptism_records!baptism_records_member_id_fkey(baptism_type)",
    )
    .in("church_branch_id", branchIds)
    .eq("is_archived", false).eq("member_status", "active")
    .order("last_name")
    .order("first_name").order("id").range(from, to)) as (MemberRow & { baptism_records: { baptism_type: string }[] })[];

  return {
    branches: branches.map((branch) => ({
      id: branch.id,
      name: branch.name,
      code: branch.code,
      isActive: branch.isActive,
    } satisfies BaptismBranch)),
    members: members.map((member) => ({
      id: member.id,
      fullName: formatMemberName(member),
      churchBranchId: member.church_branch_id ?? "",
      memberStatus: member.member_status,
      isArchived: member.is_archived,
      eligibleBaptismTypes: allowedTypes.filter(type =>
        !member.baptism_records.some(record => record.baptism_type === type),
      ),
    })),
  };
}

export async function loadBaptismRecords(
  admin: ReturnType<typeof createAdminClient>,
  branches: BaptismBranch[],
  baptismTypes?: readonly BaptismType[],
) {
  const branchIds = branches.map((branch) => branch.id);

  if (branchIds.length === 0) {
    return [] as BaptismRecord[];
  }

  const rows = await readAllPages((from, to) => admin
    .from("baptism_records")
    .select(
      "id, member_id, baptism_type, baptism_date, church_branch_id, officiated_by, location, recorded_by, notes",
    )
    .in("church_branch_id", branchIds)
    .in("baptism_type", baptismTypes ?? ["water", "holy_ghost"])
    .order("baptism_date", { ascending: false }).order("id")
    .range(from, to)) as BaptismRow[];
  const memberIds = Array.from(
    new Set(rows.map((row) => row.member_id).filter(Boolean)),
  );
  const recorderIds = Array.from(
    new Set(
      rows
        .map((row) => row.recorded_by)
        .filter((id): id is string => Boolean(id)),
    ),
  );

  const [memberResult, profileResult] = await Promise.all([
    readIdBatches(memberIds, ids => admin
        .from("members")
        .select(
          "id, first_name, middle_name, last_name, member_status, is_archived, church_branch_id",
        )
        .in("id", ids)),
    readIdBatches(recorderIds, ids => admin
        .from("profiles")
        .select("id, display_name")
        .in("id", ids)),
  ]);

  if (memberResult.error) {
    throw new Error(memberResult.error.message);
  }

  if (profileResult.error) {
    throw new Error(profileResult.error.message);
  }

  const members = new Map(
    ((memberResult.data ?? []) as MemberRow[]).map((member) => [
      member.id,
      {
        name: formatMemberName(member),
        lastName: member.last_name,
        memberStatus: member.member_status,
        isArchived: member.is_archived,
      },
    ]),
  );
  const profiles = new Map(
    ((profileResult.data ?? []) as ProfileRow[]).map((profile) => [
      profile.id,
      profile.display_name,
    ]),
  );
  const branchMap = new Map(
    branches.map((branch) => [branch.id, branch]),
  );

  return rows.map((row) => {
    const member = members.get(row.member_id);

    return {
      id: row.id,
      memberId: row.member_id,
      memberName: member?.name ?? "Unknown member",
      memberLastName: member?.lastName ?? null,
      memberStatus: member?.memberStatus ?? null,
      memberIsArchived: member?.isArchived ?? false,
      baptismType: row.baptism_type as BaptismType,
      baptismDate: row.baptism_date,
      churchBranchId: row.church_branch_id,
      branch: branchMap.get(row.church_branch_id) ?? null,
      officiatedBy: row.officiated_by,
      location: row.location,
      recordedBy: row.recorded_by,
      recordedByName: row.recorded_by
        ? profiles.get(row.recorded_by) ?? null
        : null,
      notes: row.notes,
    } satisfies BaptismRecord;
  });
}

/** Resolve only the identity linked to an already-authorized historical record. */
export async function loadBaptismHistoricalMemberName(admin: ReturnType<typeof createAdminClient>, memberId: string) {
  const { data, error } = await admin.from("members").select("first_name, middle_name, last_name").eq("id", memberId).maybeSingle();
  if (error) throw new Error("Unable to load the historical baptism member.");
  return data ? formatMemberName(data) : "Unknown member";
}

export async function loadBaptismForEdit(
  admin: ReturnType<typeof createAdminClient>,
  branches: BaptismBranch[],
  baptismId: string,
) {
  const branchIds = branches.map((branch) => branch.id);

  if (!baptismId || branchIds.length === 0) {
    return null;
  }

  const { data, error } = await admin
    .from("baptism_records")
    .select(
      "id, member_id, baptism_type, baptism_date, church_branch_id, officiated_by, location, recorded_by, notes",
    )
    .eq("id", baptismId)
    .in("church_branch_id", branchIds)
    .maybeSingle();

  if (error) {
    throw new Error(error.message);
  }

  if (!data) {
    return null;
  }

  const row = data as BaptismRow;

  return {
    id: row.id,
    memberId: row.member_id,
    baptismType: row.baptism_type as BaptismType,
    baptismDate: row.baptism_date,
    churchBranchId: row.church_branch_id,
    officiatedBy: row.officiated_by,
    location: row.location,
    recordedBy: row.recorded_by,
    notes: row.notes,
  } satisfies BaptismEditRecord;
}
