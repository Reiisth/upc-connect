import { IMPORT_CATALOG, type ImportKind, type ImportPreviewRow, type ImportRow } from "./catalog";
import { normalizeContributionAmount, contributionAmountToCents } from "@/app/portal/contributions/types";

export function importToday() {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Manila", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
}

export function describeImportRow(kind: ImportKind, data: Record<string, string | null>, defaultRegistrationDate = importToday()) {
  const fields = kind === "members" ? [[data.first_name, data.middle_name, data.last_name].filter(Boolean).join(" "), data.registered_on ?? defaultRegistrationDate, data.member_status]
    : kind === "services" ? [data.name, data.service_date, data.start_time, data.status]
    : kind === "attendance" ? [data.member_ref, data.service_ref, data.attendance_status]
    : kind === "baptisms" ? [data.member_ref, data.baptism_type, data.baptism_date ?? "Date unknown"]
    : [data.contributor_type === "visitor" ? data.visitor_name : data.member_ref ?? "Anonymous", data.amount, data.contribution_type, data.contribution_date];
  return fields.filter(Boolean).join(" · ");
}

export function normalizeImportRows(kind: ImportKind, rows: { row: number; values: Record<string, string> }[], today = importToday()) {
  const valid: ImportRow[] = [], errors: ImportPreviewRow[] = [], seen = new Set<string>();
  for (const input of rows) {
    const data: Record<string, string | null> = {};
    try {
      for (const field of IMPORT_CATALOG[kind].columns) {
        const value = input.values[field.key]?.trim() ?? "";
        if (field.required && !value) throw new Error(`${field.key} is required.`);
        if (field.options && value && !field.options.includes(value)) throw new Error(`${field.key}: use ${field.options.join(", ")}.`);
        if (value.length > (field.key === "notes" ? 2000 : field.key === "name" ? 200 : field.key === "visitor_name" ? 160 : 120)) throw new Error(`${field.key} is too long.`);
        data[field.key] = value || null;
      }
      const external_id = data.external_id!;
      if (!/^[\p{L}\p{N}][\p{L}\p{N}_.:/ -]{0,119}$/u.test(external_id)) throw new Error("external_id must start with a letter or number and contain only letters, numbers, spaces, _, -, ., :, or /.");
      if (seen.has(external_id)) throw new Error("external_id appears more than once in this file.");
      seen.add(external_id);
      delete data.external_id;
      for (const key of ["registered_on", "first_attendance_date", "service_date", "baptism_date", "contribution_date"]) {
        const value = data[key];
        if (!value) continue;
        if (!/^\d{4}-\d{2}-\d{2}$/.test(value) || value < "1900-01-01" || value > today || !Number.isFinite(Date.parse(value)) || new Date(value).toISOString().slice(0, 10) !== value) throw new Error(`${key} must be a real date from 1900 through today, written YYYY-MM-DD.`);
      }
      for (const key of ["start_time"]) if (data[key]) {
        if (!/^(?:[01]\d|2[0-3]):[0-5]\d(?::[0-5]\d)?$/.test(data[key]!)) throw new Error(`${key} must be HH:mm in Asia/Manila.`);
        data[key] = data[key]!.slice(0, 5) + (data[key]!.length === 5 ? ":00" : data[key]!.slice(5));
      }
      for (const key of ["check_in_at", "ended_at"]) if (data[key]) {
        const match = /^(\d{4}-\d{2}-\d{2})[ T]((?:[01]\d|2[0-3]):[0-5]\d(?::[0-5]\d)?)$/.exec(data[key]!);
        if (!match || !Number.isFinite(Date.parse(`${data[key]!.replace(" ", "T")}+08:00`))) throw new Error(`${key} must be YYYY-MM-DD HH:mm in Asia/Manila.`);
        const instant = new Date(`${data[key]!.replace(" ", "T")}+08:00`);
        if (match[1] < "1900-01-01" || match[1] > today || new Date(`${match[1]}T00:00:00Z`).toISOString().slice(0, 10) !== match[1]) throw new Error(`${key} must be a real historical date.`);
        data[key] = instant.toISOString();
      }
      if (kind === "members") {
        data.member_status ??= "active";
        if (data.zone && !/^[1-5]$/.test(data.zone)) throw new Error("zone must be 1 to 5.");
        if (data.department_id && !/^[\da-f]{8}-[\da-f]{4}-[\da-f]{4}-[\da-f]{4}-[\da-f]{12}$/i.test(data.department_id)) throw new Error("department_id must be a department UUID from the reference workbook.");
      }
      if (kind === "services") data.status ??= "completed";
      if (kind === "attendance" && data.attendance_status !== "present" && data.check_in_at) throw new Error("Absent and excused attendance must not have a check-in time.");
      if (kind === "contributions") {
        data.amount = normalizeContributionAmount(data.amount!);
        if (contributionAmountToCents(data.amount) <= 0 || contributionAmountToCents(data.amount) > 999_999_999_999) throw new Error("amount must be between 0.01 and 9,999,999,999.99.");
        data.payment_method ??= "cash";
        if (data.contributor_type === "member" ? !data.member_ref || data.visitor_name : data.contributor_type === "visitor" ? !!data.member_ref || !data.visitor_name : !!data.member_ref || !!data.visitor_name) throw new Error("Member contributions require member_ref; visitors require visitor_name; anonymous contributions have neither.");
      }
      valid.push({ row: input.row, external_id, data });
    } catch (error) {
      errors.push({ row: input.row, externalId: input.values.external_id ?? "", status: "error", message: error instanceof Error ? error.message : "Invalid row." });
    }
  }
  return { valid, errors };
}
