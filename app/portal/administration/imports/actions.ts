"use server";

import { createHash } from "node:crypto";
import { unstable_rethrow } from "next/navigation";
import { revalidatePortalPath } from "@/lib/portal-invalidation";
import { createAdminClient } from "@/lib/supabase/admin";
import { requireImportAccess } from "@/lib/historical-imports/access";
import { isImportKind, MAX_IMPORT_BYTES, type ImportPreview } from "@/lib/historical-imports/catalog";
import { readImportFile } from "@/lib/historical-imports/files";
import { describeImportRow, normalizeImportRows } from "@/lib/historical-imports/validation";

export async function previewHistoricalImport(form: FormData): Promise<{ preview?: ImportPreview; error?: string }> {
  try {
    const kind = form.get("kind"), sourceValue = form.get("source"), file = form.get("file");
    if (!isImportKind(kind)) throw new Error("Choose a record type.");
    const access = await requireImportAccess(kind);
    const source = typeof sourceValue === "string" ? sourceValue.trim().toLowerCase() : "";
    if (!/^[a-z0-9][a-z0-9 _.-]{0,79}$/.test(source)) throw new Error("Source must be 1–80 letters, numbers, spaces, periods, underscores or hyphens, starting with a letter or number.");
    if (!(file instanceof File) || !file.size || file.size > MAX_IMPORT_BYTES) throw new Error("Choose a file up to 2 MB.");
    let inputs: Awaited<ReturnType<typeof readImportFile>>;
    try { inputs = await readImportFile(file, kind); }
    catch (error) { throw new Error(error instanceof Error && !/zip|central directory|invalid signature|unexpected end/i.test(error.message) ? error.message : "The file could not be read. Use a fresh .xlsx or UTF-8 .csv template."); }
    const { valid, errors } = normalizeImportRows(kind, inputs);
    if (errors.length) {
      return { preview: { rows: [
        ...valid.map(row => ({ row: row.row, externalId: row.external_id, summary: describeImportRow(kind, row.data), status: "ready" as const, message: "Format valid. Fix file errors and preview again to check references and duplicates." })), ...errors,
      ].sort((a, b) => a.row - b.row), ready: valid.length, skipped: 0, errors: errors.length } };
    }
    const admin = createAdminClient();
    // Expired previews contain personal/financial input; discard this actor's old
    // staging data. Completed audit metadata and external ID mappings remain.
    const cleanup = await admin.from("historical_import_batches").delete().eq("actor_id", access.user.id).neq("status", "imported").lt("created_at", new Date(Date.now() - 86400000).toISOString());
    if (cleanup.error) throw new Error("Import storage is unavailable. Apply the historical import database migration first.");
    const { data: batch, error } = await admin.from("historical_import_batches").insert({
      actor_id: access.user.id, branch_id: access.branchId, kind, source,
      file_name: file.name.replace(/[\x00-\x1f]/g, "").slice(0, 180) || "import",
      file_hash: createHash("sha256").update(Buffer.from(await file.arrayBuffer())).digest("hex"),
      payload: valid, row_count: valid.length,
    }).select("id").single();
    if (error || !batch) throw new Error("The import preview could not be stored. Try again.");
    const checked = await admin.rpc("process_historical_import", { p_batch_id: batch.id, p_actor_id: access.user.id, p_preview: true });
    if (checked.error || !checked.data || !Array.isArray(checked.data.rows)) throw new Error("The preview could not be verified. Check your permissions and database migration.");
    const preview = checked.data as ImportPreview;
    const values = new Map(valid.map(row => [row.row, row.data]));
    return { preview: { ...preview, rows: preview.rows.map(row => ({ ...row, summary: describeImportRow(kind, values.get(row.row)!, row.registeredOn ?? undefined) })) } };
  } catch (error) {
    unstable_rethrow(error);
    return { error: error instanceof Error ? error.message : "The import could not be previewed." };
  }
}

export async function commitHistoricalImport(batchId: string): Promise<{ imported?: number; skipped?: number; error?: string }> {
  try {
    const access = await requireImportAccess();
    if (!/^[\da-f]{8}-[\da-f]{4}-[\da-f]{4}-[\da-f]{4}-[\da-f]{12}$/i.test(batchId)) throw new Error("Preview the file before importing.");
    const admin = createAdminClient();
    const { data: batch, error: lookupError } = await admin.from("historical_import_batches").select("kind,branch_id").eq("id", batchId).eq("actor_id", access.user.id).maybeSingle();
    if (lookupError || !batch || batch.branch_id !== access.branchId || !isImportKind(batch.kind)) throw new Error("This preview is unavailable for the selected branch. Preview the file again.");
    await requireImportAccess(batch.kind);
    const { data, error } = await admin.rpc("process_historical_import", { p_batch_id: batchId, p_actor_id: access.user.id, p_preview: false });
    if (error) throw new Error(error.code === "P0001" ? error.message : "The batch was not saved. No records were imported. Preview again to check for conflicting records.");
    // A successful batch changes source modules and their dependent analytics.
    for (const path of ["/portal/members", "/portal/services", "/portal/attendance", "/portal/baptisms", "/portal/contributions", "/portal/reports", "/portal/inactivity"]) revalidatePortalPath(path);
    return { imported: Number(data.imported), skipped: Number(data.skipped) };
  } catch (error) {
    unstable_rethrow(error);
    return { error: error instanceof Error ? error.message : "The import could not be saved." };
  }
}
