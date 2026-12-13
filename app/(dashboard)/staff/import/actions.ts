"use server";

import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { writeAudit } from "@/lib/audit";
import { actionError, UserFacingError } from "@/lib/actions";
import { authorize } from "@/lib/auth/current-user";
import { findDuplicateKeys, parseStaffRow, STAFF_IMPORT_COLUMNS, type StaffImportRow } from "@/lib/domain/staffImportRows";
import { readSheet } from "@/lib/reports/excel/registryImport";
import { count, MAX_IMPORT_ROWS, readUpload, safeRead } from "@/lib/importUpload";
import type { ExcelImportReport, ExcelImportState } from "@/components/forms/ExcelImportForm";

/** R-35: validate (and optionally import) staff from the Excel template. Rows with problems are skipped, never half-saved. */
export async function importStaff(_prev: ExcelImportState, fd: FormData): Promise<ExcelImportState> {
  try {
    const user = await authorize("admin.import");
    const upload = await readUpload(fd);
    const { rows } = await safeRead(() => readSheet(upload.buffer, { columns: STAFF_IMPORT_COLUMNS, keyColumn: "staffNo" }));
    if (rows.length === 0) throw new UserFacingError("No staff rows found. Row 1 must have the template's column names.");
    if (rows.length > MAX_IMPORT_ROWS) throw new UserFacingError(`Too many rows (${rows.length}). Import at most ${MAX_IMPORT_ROWS} at a time.`);

    const problems: ExcelImportReport["problems"] = [];
    const good: { rowNumber: number; value: StaffImportRow }[] = [];
    for (const r of rows) {
      const res = parseStaffRow(r.raw);
      if (res.ok) good.push({ rowNumber: r.rowNumber, value: res.value });
      else problems.push({ row: r.rowNumber, key: String(r.raw.staffNo ?? ""), messages: res.errors });
    }

    const dupNo = findDuplicateKeys(good.map((g) => ({ rowNumber: g.rowNumber, key: g.value.staffNo })), "Staff no");
    const dupNic = findDuplicateKeys(good.map((g) => ({ rowNumber: g.rowNumber, key: g.value.nic })), "NIC");
    const [byNo, byNic] = await Promise.all([
      db.staff.findMany({ where: { staffNo: { in: good.map((g) => g.value.staffNo) } }, select: { staffNo: true } }),
      db.staff.findMany({ where: { nicNormalized: { in: good.map((g) => g.value.nic) }, deletedAt: null }, select: { nicNormalized: true, staffNo: true } }),
    ]);
    const existingNo = new Set(byNo.map((s) => s.staffNo));
    const existingNic = new Map(byNic.map((s) => [s.nicNormalized, s.staffNo]));
    const importable = good.filter((g) => {
      const msgs = [
        dupNo.get(g.rowNumber),
        dupNic.get(g.rowNumber),
        existingNo.has(g.value.staffNo) ? `Staff no ${g.value.staffNo} already exists in the system` : undefined,
        existingNic.has(g.value.nic) ? `This NIC already belongs to staff ${existingNic.get(g.value.nic)}` : undefined,
      ].filter((m): m is string => !!m);
      if (msgs.length) problems.push({ row: g.rowNumber, key: g.value.staffNo, messages: msgs });
      return msgs.length === 0;
    });
    problems.sort((a, b) => a.row - b.row);

    let imported = 0;
    if (!upload.dryRun && importable.length > 0) {
      imported = await db.$transaction(
        async (tx) => {
          for (const { value: v } of importable) {
            const { qualifications, ...staff } = v;
            await tx.staff.create({
              data: {
                ...staff,
                nicNormalized: v.nic,
                createdById: user.id,
                updatedById: user.id,
                ...(qualifications.length ? { qualifications: { create: qualifications } } : {}),
              },
            });
          }
          await writeAudit(tx, {
            userId: user.id,
            action: "import.staff",
            entity: "Staff",
            summary: `Excel import: ${importable.length} staff added, ${count(problems.length, "row")} skipped`,
            after: { file: upload.name, rows: rows.length, imported: importable.length, skipped: problems.length },
          });
          return importable.length;
        },
        { timeout: 300_000, maxWait: 10_000 },
      );
      revalidatePath("/staff");
    }

    return {
      ok: true,
      report: { dryRun: upload.dryRun, total: rows.length, imported, problems },
      message: upload.dryRun
        ? `Check complete: ${importable.length} of ${count(rows.length, "row")} ready to import${problems.length ? `, ${problems.length} ${problems.length === 1 ? "needs" : "need"} fixing` : ""}.`
        : `Imported ${imported} staff${problems.length ? `; ${count(problems.length, "row")} ${problems.length === 1 ? "was" : "were"} skipped (see below)` : ""}.`,
    };
  } catch (err) {
    return actionError(err);
  }
}
