import "server-only";
import ExcelJS from "exceljs";
import { Readable } from "node:stream";
import { inflateRawSync } from "node:zlib";
import { IMPORT_CATALOG, MAX_IMPORT_BYTES, MAX_IMPORT_ROWS, type ImportKind } from "./catalog";

// Inspect every XLSX ZIP entry before the workbook parser sees it. Reject ZIP64,
// encrypted/oversized archives, misleading sizes, and embedded active content.
function validateWorkbookArchive(bytes: Buffer) {
  let end = -1;
  for (let i = bytes.length - 22; i >= Math.max(0, bytes.length - 65557); i--) {
    if (bytes.readUInt32LE(i) === 0x06054b50) { end = i; break; }
  }
  if (end < 0) throw new Error("Invalid Excel workbook. Save it as .xlsx and try again.");
  const entries = bytes.readUInt16LE(end + 10);
  let offset = bytes.readUInt32LE(end + 16), total = 0, cells = 0, rows = 0;
  if (entries > 1000 || bytes.readUInt16LE(end + 4) !== 0 || bytes.readUInt16LE(end + 6) !== 0) throw new Error("This workbook is too complex. Use the import template.");
  for (let i = 0; i < entries; i++) {
    if (offset + 46 > bytes.length || bytes.readUInt32LE(offset) !== 0x02014b50) throw new Error("Invalid workbook archive.");
    const flags = bytes.readUInt16LE(offset + 8), method = bytes.readUInt16LE(offset + 10);
    const compressed = bytes.readUInt32LE(offset + 20), expanded = bytes.readUInt32LE(offset + 24);
    const nameLength = bytes.readUInt16LE(offset + 28), extra = bytes.readUInt16LE(offset + 30), comment = bytes.readUInt16LE(offset + 32);
    const local = bytes.readUInt32LE(offset + 42), name = bytes.subarray(offset + 46, offset + 46 + nameLength).toString("utf8");
    total += expanded;
    if (flags & 1 || expanded > 8 * 1024 * 1024 || total > 20 * 1024 * 1024 || ![0, 8].includes(method) || /vbaProject|embeddings\//i.test(name)) throw new Error("Workbook content is unsupported or too large. Use a plain import template.");
    if (local + 30 > bytes.length || bytes.readUInt32LE(local) !== 0x04034b50) throw new Error("Invalid workbook entry.");
    const start = local + 30 + bytes.readUInt16LE(local + 26) + bytes.readUInt16LE(local + 28);
    if (start + compressed > bytes.length) throw new Error("Invalid workbook entry size.");
    const content = bytes.subarray(start, start + compressed);
    const actual = method === 8 ? inflateRawSync(content, { maxOutputLength: 8 * 1024 * 1024 }) : content;
    const xml = actual.toString("utf8");
    if (actual.length !== expanded || /<!DOCTYPE|<!ENTITY/i.test(xml)) throw new Error("Invalid or unsupported workbook content.");
    if (/^xl\/worksheets\/[^/]+\.xml$/.test(name)) {
      cells += (xml.match(/<c\b/g) ?? []).length;
      rows += (xml.match(/<row\b/g) ?? []).length;
      for (const match of xml.matchAll(/<row\b[^>]*\br=["'](\d+)["']/g)) if (Number(match[1]) > MAX_IMPORT_ROWS + 1) throw new Error("Import up to 500 rows at a time.");
      if (rows > MAX_IMPORT_ROWS + 200 || cells > MAX_IMPORT_ROWS * 40 + 1000) throw new Error("This workbook exceeds the import row/cell limits. Use one data sheet at a time.");
    }
    if (name === "xl/sharedStrings.xml" && (xml.match(/<si\b/g) ?? []).length > MAX_IMPORT_ROWS * 40 + 1000) throw new Error("This workbook has too many text cells. Use the import template.");
    offset += 46 + nameLength + extra + comment;
  }
}

export async function readImportFile(file: File, kind: ImportKind): Promise<{ row: number; values: Record<string, string> }[]> {
  if (!file.size || file.size > MAX_IMPORT_BYTES) throw new Error("Choose a nonempty .xlsx or .csv file no larger than 2 MB.");
  const extension = file.name.split(".").pop()?.toLowerCase();
  if (extension !== "xlsx" && extension !== "csv") throw new Error("Use an .xlsx or UTF-8 .csv file. Save older .xls files as .xlsx first.");
  const bytes = Buffer.from(await file.arrayBuffer());
  const workbook = new ExcelJS.Workbook();
  if (extension === "xlsx") {
    validateWorkbookArchive(bytes);
    await workbook.xlsx.load(bytes as unknown as Parameters<typeof workbook.xlsx.load>[0]);
  } else {
    await workbook.csv.read(Readable.from([bytes]), { map: value => value, parserOptions: { maxRows: MAX_IMPORT_ROWS + 2 } });
  }
  const sheets = workbook.worksheets.filter(sheet => sheet.name !== "Instructions" && sheet.actualRowCount > 0);
  if (sheets.length !== 1) throw new Error("Upload one data sheet at a time. Keep only the selected record type and the optional Instructions sheet.");
  const sheet = sheets[0];
  if (sheet.rowCount > MAX_IMPORT_ROWS + 1 || sheet.columnCount > 40) throw new Error("Import up to 500 rows and 40 columns at a time.");
  const headers: string[] = [];
  sheet.getRow(1).eachCell({ includeEmpty: true }, (cell, column) => {
    if (typeof cell.value !== "string") throw new Error("The first row must contain column headers.");
    const header = cell.value.replace(/^\uFEFF/, "").trim().toLowerCase().replace(/\s+/g, "_");
    if (!IMPORT_CATALOG[kind].columns.some(field => field.key === header)) throw new Error(`Unknown column: ${header || column}. Use the template headers.`);
    if (headers.includes(header)) throw new Error(`Duplicate column: ${header}.`);
    headers[column - 1] = header;
  });
  for (const field of IMPORT_CATALOG[kind].columns) if (field.required && !headers.includes(field.key)) throw new Error(`Missing required column: ${field.key}.`);
  const rows: { row: number; values: Record<string, string> }[] = [];
  sheet.eachRow((row, number) => {
    if (number === 1) return;
    const values: Record<string, string> = {};
    row.eachCell({ includeEmpty: true }, (cell, column) => {
      if (!headers[column - 1] && cell.value !== null) throw new Error(`Row ${number}: a value has no column header.`);
      const value = cell.value;
      if (value !== null && typeof value === "object" && !(value instanceof Date)) throw new Error(`Row ${number}: formulas, errors, hyperlinks, and rich text are unsupported. Paste values only.`);
      const field = headers[column - 1];
      if (["external_id", "member_ref", "service_ref", "department_id"].includes(field) && typeof value === "number" && !Number.isSafeInteger(value)) throw new Error(`Row ${number}: store identifiers as text to preserve their exact value.`);
      const text = value instanceof Date
        ? ["start_time", "end_time"].includes(field) ? value.toISOString().slice(11, 19)
          : ["check_in_at", "ended_at"].includes(field) ? value.toISOString().slice(0, 19).replace("T", " ") : value.toISOString().slice(0, 10)
        : value === null ? "" : String(value).trim();
      if (text.length > 2000) throw new Error(`Row ${number}: a cell exceeds 2,000 characters.`);
      if (headers[column - 1]) values[headers[column - 1]] = text;
    });
    if (Object.values(values).some(Boolean)) rows.push({ row: number, values });
  });
  if (!rows.length) throw new Error("The file has headers but no records. Add your records below the header row.");
  if (rows.length > MAX_IMPORT_ROWS) throw new Error("Import up to 500 rows at a time.");
  return rows;
}

export async function makeImportTemplate(kind: ImportKind, format: "csv" | "xlsx") {
  const columns = IMPORT_CATALOG[kind].columns;
  if (format === "csv") return Buffer.from("\uFEFF" + columns.map(field => field.key).join(",") + "\r\n", "utf8");
  const workbook = new ExcelJS.Workbook();
  const sheet = workbook.addWorksheet(kind);
  sheet.addRow(columns.map(field => field.key));
  sheet.views = [{ state: "frozen", ySplit: 1 }];
  columns.forEach((field, index) => {
    sheet.getColumn(index + 1).width = Math.min(40, Math.max(22, field.key.length + 4));
    sheet.getColumn(index + 1).numFmt = "@";
    sheet.getCell(1, index + 1).note = `${field.required ? "Required. " : "Optional. "}${field.help}${field.options ? ` Options: ${field.options.join(", ")}.` : ""}`;
  });
  sheet.getRow(1).font = { bold: true, color: { argb: "FFFFFFFF" } };
  sheet.getRow(1).fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF203264" } };
  const instructions = workbook.addWorksheet("Instructions");
  instructions.columns = [{ width: 26 }, { width: 100 }];
  instructions.addRow(["Historical import", IMPORT_CATALOG[kind].label]);
  instructions.addRow(["Dates", "Use YYYY-MM-DD. Times are Asia/Manila. Paste values, not formulas."]);
  instructions.addRow(["Source and external_id", "Use the same source label and original IDs for related files and retries. Existing records are never overwritten."]);
  instructions.addRow(["Import order", "Members and Services first; Attendance, Baptisms, and Contributions afterwards."]);
  instructions.addRow(["Branch", "All rows belong to the branch selected in the portal top bar."]);
  instructions.addRow(["Limit", "500 rows / 2 MB per file. Remove unused data sheets before uploading."]);
  instructions.addRow([]);
  for (const field of columns) instructions.addRow([field.key + (field.required ? " *" : ""), field.help + (field.options ? ` Options: ${field.options.join(", ")}.` : "")]);
  instructions.eachRow(row => { row.alignment = { vertical: "top", wrapText: true }; });
  return Buffer.from(await workbook.xlsx.writeBuffer());
}
