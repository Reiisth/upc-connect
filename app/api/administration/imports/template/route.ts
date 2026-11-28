import ExcelJS from "exceljs";
import { canImportKind, requireImportAccess } from "@/lib/historical-imports/access";
import { IMPORT_KINDS, isImportKind } from "@/lib/historical-imports/catalog";
import { makeImportTemplate } from "@/lib/historical-imports/files";
import { createAdminClient } from "@/lib/supabase/admin";
import { readAllPages } from "@/lib/supabase/read-all-pages";

export async function GET(request: Request) {
  const params = new URL(request.url).searchParams;
  const kind = params.get("kind"), format = params.get("format");
  if (kind !== "references" && (!isImportKind(kind) || !["csv", "xlsx"].includes(format ?? ""))) return Response.json({ error: "Choose a valid template." }, { status: 400 });
  const access = await requireImportAccess(isImportKind(kind) ? kind : undefined);
  let bytes: Buffer, fileName: string;
  if (kind === "references") {
    const kinds = IMPORT_KINDS.filter(value => canImportKind(access.permissions, value));
    if (!kinds.length) return Response.json({ error: "The Historical Imports permission is required to download import references." }, { status: 403 });
    const memberReferences = kinds.some(value => ["members", "attendance", "baptisms", "contributions"].includes(value));
    const serviceReferences = kinds.some(value => ["services", "attendance", "contributions"].includes(value));
    const admin = createAdminClient();
    const [members, services, types, departments] = await Promise.all([
      memberReferences ? readAllPages((from, to) => admin.from("members").select("id,first_name,middle_name,last_name,is_archived").eq("church_branch_id", access.branchId).order("id").range(from, to)) : Promise.resolve([]),
      serviceReferences ? readAllPages((from, to) => admin.from("services").select("id,name,service_date,service_type,status").eq("church_branch_id", access.branchId).order("id").range(from, to)) : Promise.resolve([]),
      admin.from("service_types").select("key,name").order("name"),
      admin.from("departments").select("id,name").order("name"),
    ]);
    if (types.error || departments.error) return Response.json({ error: "Reference data could not be loaded." }, { status: 503 });
    const workbook = new ExcelJS.Workbook();
    const tables = [
      { name: "Members", headers: ["member_ref", "name", "archived"], rows: members.map(row => [row.id, [row.first_name, row.middle_name, row.last_name].filter(Boolean).join(" "), row.is_archived ? "Yes" : "No"]) },
      { name: "Services", headers: ["service_ref", "name", "service_date", "service_type", "status"], rows: services.map(row => [row.id, row.name, row.service_date, row.service_type, row.status]) },
      { name: "Service Types", headers: ["service_type", "name"], rows: (types.data ?? []).map(row => [row.key, row.name]) },
      { name: "Departments", headers: ["department_id", "name"], rows: (departments.data ?? []).map(row => [row.id, row.name]) },
    ];
    for (const table of tables) {
      const sheet = workbook.addWorksheet(table.name);
      sheet.addRow(table.headers);
      sheet.addRows(table.rows);
      sheet.views = [{ state: "frozen", ySplit: 1 }];
      sheet.getRow(1).font = { bold: true };
      sheet.columns.forEach(column => { column.width = 38; column.numFmt = "@"; });
    }
    bytes = Buffer.from(await workbook.xlsx.writeBuffer());
    fileName = "historical-import-references.xlsx";
  } else {
    bytes = await makeImportTemplate(kind as Parameters<typeof makeImportTemplate>[0], format as "csv" | "xlsx");
    fileName = `historical-${kind}-template.${format}`;
  }
  return new Response(new Uint8Array(bytes), { headers: {
    "Content-Type": format === "csv" && kind !== "references" ? "text/csv; charset=utf-8" : "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    "Content-Disposition": `attachment; filename="${fileName}"`,
    "Cache-Control": "private, no-store",
    "X-Content-Type-Options": "nosniff",
  } });
}
