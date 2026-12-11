"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db } from "@/lib/db";
import { actionError, UserFacingError, type ActionState } from "@/lib/actions";
import { authorize } from "@/lib/auth/current-user";
import type { ExamKind } from "@/lib/domain/nationalExams";
import { parseNationalRow, parseSubjectLines, type NationalRow } from "@/lib/domain/nationalRows";
import { readNationalRows } from "@/lib/reports/excel/nationalImport";
import { auditNational, resolveRows, saveResolved, type Problem } from "@/lib/national/service";

const kindSchema = z.enum(["scholarship", "ol", "al"]);
const MAX_BYTES = 5 * 1024 * 1024;
const MAX_ROWS = 5000;
const LABEL: Record<ExamKind, string> = { scholarship: "Scholarship", ol: "O/L", al: "A/L" };

export type NationalImportState = ActionState & { report?: { dryRun: boolean; total: number; created: number; updated: number; problems: Problem[] } };

/** R-21–R-23 import: validate (and optionally save) a filled Excel template. Rows with problems are skipped, never half-saved. */
export async function importNational(_prev: NationalImportState, fd: FormData): Promise<NationalImportState> {
  try {
    const user = await authorize("nationalExams.edit");
    const kind = kindSchema.parse(fd.get("kind"));
    const file = fd.get("file");
    if (!(file instanceof File) || file.size === 0) throw new UserFacingError("Choose the filled Excel file (.xlsx).");
    if (!file.name.toLowerCase().endsWith(".xlsx")) throw new UserFacingError("Only .xlsx files are supported.");
    if (file.size > MAX_BYTES) throw new UserFacingError("The file is larger than 5 MB. Split it by year.");
    const dryRun = fd.get("dryRun") === "on";
    let raws;
    try {
      raws = await readNationalRows(Buffer.from(await file.arrayBuffer()), kind);
    } catch {
      throw new UserFacingError("Could not read that file. Is it a valid .xlsx made from the template?");
    }
    if (raws.length === 0) throw new UserFacingError("No result rows found. Row 1 must have the template's column names.");
    if (raws.length > MAX_ROWS) throw new UserFacingError(`Too many rows (${raws.length}). Import at most ${MAX_ROWS} at a time.`);

    const problems: Problem[] = [];
    const parsed: { rowNumber: number; value: NationalRow }[] = [];
    for (const r of raws) {
      const res = parseNationalRow(kind, r.raw, r.subjects);
      if (res.ok) parsed.push({ rowNumber: r.rowNumber, value: res.value });
      else problems.push({ row: r.rowNumber, admissionNo: String(r.raw.admissionNo ?? ""), messages: res.errors });
    }
    const { good, problems: refProblems } = await resolveRows(parsed);
    problems.push(...refProblems);
    problems.sort((a, b) => a.row - b.row);

    let created = 0;
    let updated = 0;
    if (!dryRun && good.length > 0) {
      await db.$transaction(
        async (tx) => {
          ({ created, updated } = await saveResolved(tx, good));
          await auditNational(tx, user.id, "import", kind, `Excel import (${LABEL[kind]}): ${created} added, ${updated} replaced, ${problems.length} rows skipped`, { file: file.name, rows: raws.length });
        },
        { timeout: 300_000, maxWait: 10_000 },
      );
      revalidatePath("/national-exams", "layout");
    }
    return {
      ok: true,
      report: { dryRun, total: raws.length, created, updated, problems },
      message: dryRun ? `Check complete: ${good.length} of ${raws.length} rows are ready to import${problems.length ? `, ${problems.length} need fixing` : ""}.` : `Imported ${created + updated} results (${created} new, ${updated} replaced)${problems.length ? `; ${problems.length} rows were skipped` : ""}.`,
    };
  } catch (err) {
    return actionError(err);
  }
}

/** Enter or correct one student's result by hand. Matches on year + index number, so saving again replaces it. */
export async function saveResult(_prev: ActionState, fd: FormData): Promise<ActionState> {
  try {
    const user = await authorize("nationalExams.edit");
    const kind = kindSchema.parse(fd.get("kind"));
    const raw = Object.fromEntries([...fd.entries()].filter(([, v]) => typeof v === "string")) as Record<string, string>;
    const subjects = kind === "scholarship" ? {} : parseSubjectLines(raw.subjectsText ?? "");
    const parsed = parseNationalRow(kind, raw, subjects);
    if (!parsed.ok) return { error: parsed.errors.join(". ") };
    const { good, problems } = await resolveRows([{ rowNumber: 1, value: parsed.value }]);
    if (problems.length) return { error: problems[0].messages.join(". ") };
    await db.$transaction(async (tx) => {
      const r = await saveResolved(tx, good);
      await auditNational(tx, user.id, r.updated ? "update" : "create", kind, `${LABEL[kind]} ${parsed.value.year} index ${parsed.value.indexNo} for ${parsed.value.admissionNo}${r.updated ? " (replaced)" : ""}`, parsed.value);
    });
    revalidatePath("/national-exams", "layout");
    return { ok: true, message: "Result saved." };
  } catch (err) {
    return actionError(err);
  }
}

export async function deleteResult(_prev: ActionState, fd: FormData): Promise<ActionState> {
  try {
    const user = await authorize("nationalExams.edit");
    const kind = kindSchema.parse(fd.get("kind"));
    const id = z.string().min(1).parse(fd.get("id"));
    await db.$transaction(async (tx) => {
      const model = kind === "scholarship" ? tx.scholarshipResult : kind === "ol" ? tx.oLResult : tx.aLResult;
      const row = await (model as unknown as { findUnique: (a: object) => Promise<{ year: number; indexNo: string } | null> }).findUnique({ where: { id } });
      if (!row) throw new UserFacingError("Result not found.");
      await (model as unknown as { delete: (a: object) => Promise<unknown> }).delete({ where: { id } });
      await auditNational(tx, user.id, "delete", kind, `${LABEL[kind]} ${row.year} index ${row.indexNo} deleted`);
    });
    revalidatePath("/national-exams", "layout");
    return { ok: true, message: "Result deleted." };
  } catch (err) {
    return actionError(err);
  }
}
