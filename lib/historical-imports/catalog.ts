export const IMPORT_KINDS = ["members", "services", "attendance", "baptisms", "contributions"] as const;
export type ImportKind = typeof IMPORT_KINDS[number];
export const MAX_IMPORT_ROWS = 500;
export const MAX_IMPORT_BYTES = 2 * 1024 * 1024;
export type ImportColumn = { key: string; required?: boolean; help: string; options?: string[] };
export const IMPORT_CATALOG: Record<ImportKind, { label: string; columns: ImportColumn[] }> = {
  members: { label: "Members", columns: [
    { key: "external_id", required: true, help: "A unique, permanent ID from your old member list." },
    { key: "first_name", required: true, help: "First name." },
    { key: "middle_name", help: "Middle name, if known." },
    { key: "last_name", required: true, help: "Last name." },
    { key: "registered_on", help: "Optional original registration date, YYYY-MM-DD. Blank or omitted defaults to today in Asia/Manila." },
    { key: "member_status", help: "Current status. Defaults to active.", options: ["active", "inactive"] },
    { key: "first_attendance_date", help: "First attendance date, YYYY-MM-DD, if known." },
    { key: "department_id", help: "Department UUID from the reference workbook, if known." },
    { key: "position", help: "Church position, if known." },
    { key: "zone", help: "Zone number, 1 to 5." },
  ] },
  services: { label: "Services", columns: [
    { key: "external_id", required: true, help: "A unique, permanent ID from your old service list." },
    { key: "name", required: true, help: "Service name." },
    { key: "service_type", required: true, help: "Service type key from the reference workbook." },
    { key: "service_date", required: true, help: "Historical service date, YYYY-MM-DD." },
    { key: "start_time", required: true, help: "Start time, HH:mm, in Asia/Manila." },
    { key: "ended_at", help: "End date/time, YYYY-MM-DD HH:mm in Asia/Manila, if known. Completed services only." },
    { key: "status", help: "Defaults to completed.", options: ["completed", "cancelled"] },
    { key: "notes", help: "Optional historical notes." },
  ] },
  attendance: { label: "Attendance", columns: [
    { key: "external_id", required: true, help: "A unique, permanent ID for this attendance record." },
    { key: "member_ref", required: true, help: "Member UUID from the reference workbook, or external_id from a Members import using the same source." },
    { key: "service_ref", required: true, help: "Service UUID, or external_id from a Services import using the same source." },
    { key: "attendance_status", required: true, help: "The recorded attendance result.", options: ["present", "excused", "absent"] },
    { key: "check_in_at", help: "If known: YYYY-MM-DD HH:mm, Asia/Manila. Leave blank for unknown; absent/excused must be blank." },
    { key: "notes", help: "Optional historical notes." },
  ] },
  baptisms: { label: "Baptisms", columns: [
    { key: "external_id", required: true, help: "A unique, permanent ID for this baptism." },
    { key: "member_ref", required: true, help: "Member UUID, or external_id from a Members import using the same source." },
    { key: "baptism_type", required: true, help: "Baptism type.", options: ["water", "holy_ghost"] },
    { key: "baptism_date", help: "YYYY-MM-DD, or blank when unknown." },
    { key: "officiated_by", help: "Name of the officiating person, if known." },
    { key: "location", help: "Location, if known." },
    { key: "notes", help: "Optional historical notes." },
  ] },
  contributions: { label: "Financial Contributions", columns: [
    { key: "external_id", required: true, help: "A unique, permanent receipt/record ID. Keep it unchanged when retrying an import." },
    { key: "contributor_type", required: true, help: "Donor category.", options: ["member", "visitor", "anonymous"] },
    { key: "member_ref", help: "Required for member contributions: member UUID or imported external_id." },
    { key: "visitor_name", help: "Required only for visitor contributions." },
    { key: "service_ref", help: "Optional same-branch service UUID or imported external_id." },
    { key: "contribution_type", required: true, help: "Contribution category.", options: ["tithe", "love_offering", "other"] },
    { key: "amount", required: true, help: "Positive decimal amount, up to two decimal places. Do not include currency symbols or thousands separators." },
    { key: "contribution_date", required: true, help: "Original accounting date, YYYY-MM-DD." },
    { key: "payment_method", help: "Defaults to cash.", options: ["cash", "gcash", "bank_transfer", "other"] },
    { key: "notes", help: "Optional historical notes." },
  ] },
};

export function isImportKind(value: unknown): value is ImportKind {
  return typeof value === "string" && IMPORT_KINDS.includes(value as ImportKind);
}

export type ImportRow = { row: number; external_id: string; data: Record<string, string | null> };
export type ImportPreviewRow = { row: number; externalId: string; status: "ready" | "skip" | "error"; message: string; summary?: string; registeredOn?: string | null };
export type ImportPreview = { batchId?: string; rows: ImportPreviewRow[]; ready: number; skipped: number; errors: number };
