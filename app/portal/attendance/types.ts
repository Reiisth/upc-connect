import type {
  ServiceBranch,
  ServiceRecord,
} from "../services/types";
import { canRecordServiceAttendance } from "../services/lifecycle";

export const ATTENDANCE_STATUSES = [
  "present",
  "excused",
  "absent",
] as const;

export const QR_SCANNABLE_SERVICE_STATUSES = [
  "ongoing",
] as const;

export type AttendanceStatus =
  (typeof ATTENDANCE_STATUSES)[number];

export type QrScannableServiceStatus =
  (typeof QR_SCANNABLE_SERVICE_STATUSES)[number];

export type AttendanceMember = {
  id: string;
  firstName: string | null;
  middleName: string | null;
  lastName: string | null;
  memberStatus: string | null;
  isArchived: boolean;
  churchBranchId: string;
  homeBranchName?: string;
};

export type AttendanceRecord = {
  id: string;
  memberId: string;
  status: AttendanceStatus;
  checkInTime: string | null;
  method: string | null;
  recordedBy: string | null;
  recordedByName: string | null;
};

export type AttendanceMemberRow = {
  member: AttendanceMember;
  attendance: AttendanceRecord | null;
  isCurrentlyEligible: boolean;
};

export type AttendanceSummary = {
  totalEligible: number;
  present: number;
  unrecorded: number;
  excused: number;
  absent: number;
  totalRecorded: number;
  totalCheckIns: number;
};

export type AttendanceService = ServiceRecord & {
  branch: ServiceBranch | null;
};

export type QrAttendanceResult =
  | {
    outcome: "recorded";
    recordId?: string;
    memberName: string;
    memberStatus?: string | null;
    homeBranchName?: string;
    visitingMember?: boolean;
    attendanceStatus: AttendanceStatus;
    checkInTime: string;
  }
  | {
    outcome: "duplicate";
    memberName: string;
    memberStatus?: string | null;
    homeBranchName?: string;
    visitingMember?: boolean;
    attendanceStatus: AttendanceStatus;
    checkInTime: string | null;
    method: string | null;
  };

export function canScanServiceStatus(
  status: string,
): status is QrScannableServiceStatus {
  return canRecordServiceAttendance(status);
}

export function formatMemberName(member: AttendanceMember) {
  return [
    member.firstName,
    member.middleName,
    member.lastName,
  ]
    .filter(Boolean)
    .join(" ") || `Member ${member.id}`;
}

export function formatAttendanceStatus(value: string) {
  return value.charAt(0).toUpperCase() + value.slice(1);
}

export function getAttendanceSummary(
  rows: AttendanceMemberRow[],
): AttendanceSummary {
  const summary: AttendanceSummary = {
    totalEligible: rows.filter((row) => row.isCurrentlyEligible).length,
    present: 0,
    unrecorded: 0,
    excused: 0,
    absent: 0,
    totalRecorded: 0,
    totalCheckIns: 0,
  };

  for (const row of rows) {
    if (!row.attendance) {
      if (row.isCurrentlyEligible) summary.unrecorded += 1;
      continue;
    }

    summary[row.attendance.status] += 1;
    summary.totalRecorded += 1;
    if (row.attendance.status === "present") summary.totalCheckIns += 1;
  }

  return summary;
}

export function isVisitingMember(homeBranchId: string, serviceBranchId: string) {
  return Boolean(homeBranchId && serviceBranchId && homeBranchId !== serviceBranchId);
}

export type PresentMember = {
  visitor?: boolean;
  recordId: string;
  memberName: string;
  method: string | null;
  checkInTime: string | null;
  visitingMember: boolean;
  homeBranchName: string;
};

export function getPresentMembers(rows: AttendanceMemberRow[], serviceBranchId: string): PresentMember[] {
  return rows.flatMap(({ member, attendance }) => attendance?.status === "present" ? [{
    recordId: attendance.id,
    memberName: formatMemberName(member),
    method: attendance.method,
    checkInTime: attendance.checkInTime,
    visitingMember: isVisitingMember(member.churchBranchId, serviceBranchId),
    homeBranchName: member.homeBranchName ?? "Home branch unknown",
  }] : []).sort((a, b) =>
    (Date.parse(b.checkInTime ?? "") || 0) - (Date.parse(a.checkInTime ?? "") || 0) ||
    a.memberName.localeCompare(b.memberName));
}
