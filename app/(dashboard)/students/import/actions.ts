"use server";

import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { writeAudit } from "@/lib/audit";
import { actionError, UserFacingError, type ActionState } from "@/lib/actions";
import { authorize } from "@/lib/auth/current-user";
import { findDuplicateAdmissions, parseStudentRow, type StudentImportRow } from "@/lib/domain/importRows";
import { readRows } from "@/lib/reports/excel/studentImport";

export type ImportReport = {
  dryRun: boolean;
  total: number;
  imported: number;
  problems: { row: number; admissionNo: string; messages: string[] }[];
};
export type ImportState = ActionState & { report?: ImportReport };

const MAX_BYTES = 5 * 1024 * 1024;
const MAX_ROWS = 5000;

/** R-35: validate (and optionally import) students from the Excel template. Rows with problems are skipped, never half-saved. */
export async function importStudents(_prev: ImportState, fd: FormData): Promise<ImportState> {
  try {
    const user = await authorize("admin.import");
    const file = fd.get("file");
    if (!(file instanceof File) || file.size === 0) throw new UserFacingError("Choose the filled Excel file (.xlsx).");
    if (!file.name.toLowerCase().endsWith(".xlsx")) throw new UserFacingError("Only .xlsx files are supported. Save the sheet as Excel Workbook.");
    if (file.size > MAX_BYTES) throw new UserFacingError("The file is larger than 5 MB. Split it by year.");
    const dryRun = fd.get("dryRun") === "on";

    let rows;
    try {
      rows = await readRows(Buffer.from(await file.arrayBuffer()));
    } catch {
      throw new UserFacingError("Could not read that file. Is it a valid .xlsx made from the template?");
    }
    if (rows.length === 0) throw new UserFacingError("No student rows found. Row 1 must have the template's column names.");
    if (rows.length > MAX_ROWS) throw new UserFacingError(`Too many rows (${rows.length}). Import at most ${MAX_ROWS} at a time.`);

    const problems: ImportReport["problems"] = [];
    const good: { rowNumber: number; value: StudentImportRow }[] = [];
    for (const r of rows) {
      const res = parseStudentRow(r.raw);
      if (res.ok) good.push({ rowNumber: r.rowNumber, value: res.value });
      else problems.push({ row: r.rowNumber, admissionNo: String(r.raw.admissionNo ?? ""), messages: res.errors });
    }

    const dupes = findDuplicateAdmissions(good.map((g) => ({ rowNumber: g.rowNumber, admissionNo: g.value.admissionNo })));
    const existing = new Set(
      (await db.student.findMany({ where: { admissionNo: { in: good.map((g) => g.value.admissionNo) } }, select: { admissionNo: true } })).map((s) => s.admissionNo),
    );
    const importable = good.filter((g) => {
      const msg = dupes.get(g.rowNumber) ?? (existing.has(g.value.admissionNo) ? `Admission no ${g.value.admissionNo} already exists in the system` : null);
      if (msg) problems.push({ row: g.rowNumber, admissionNo: g.value.admissionNo, messages: [msg] });
      return !msg;
    });
    problems.sort((a, b) => a.row - b.row);

    let imported = 0;
    if (!dryRun && importable.length > 0) {
      imported = await db.$transaction(
        async (tx) => {
          const classCache = new Map<string, string>();
          const classFor = async (e: NonNullable<StudentImportRow["enrolment"]>) => {
            const key = `${e.year}|${e.grade}|${e.className}`;
            const hit = classCache.get(key);
            if (hit) return hit;
            const year = await tx.academicYear.upsert({ where: { year: e.year }, create: { year: e.year }, update: {} });
            const grade = await tx.grade.findUniqueOrThrow({ where: { level: e.grade } });
            const k = { academicYearId_gradeId_name: { academicYearId: year.id, gradeId: grade.id, name: e.className } };
            const cls = (await tx.class.findUnique({ where: k })) ?? (await tx.class.create({ data: { academicYearId: year.id, gradeId: grade.id, name: e.className, medium: e.medium } }));
            classCache.set(key, cls.id);
            return cls.id;
          };
          for (const { value: v } of importable) {
            const classId = v.enrolment ? await classFor(v.enrolment) : null;
            const yearRow = v.enrolment ? await tx.academicYear.findUniqueOrThrow({ where: { year: v.enrolment.year } }) : null;
            await tx.student.create({
              data: {
                admissionNo: v.admissionNo,
                fullName: v.fullName,
                nameWithInitials: v.nameWithInitials,
                nic: v.nic,
                nicNormalized: v.nic,
                dob: v.dob,
                gender: v.gender,
                religion: v.religion,
                admissionDate: v.admissionDate,
                address: v.address,
                leavingDate: v.leavingDate,
                leavingReason: v.leavingReason,
                createdById: user.id,
                updatedById: user.id,
                ...(v.guardian ? { guardians: { create: v.guardian } } : {}),
                ...(classId && yearRow
                  ? { enrolments: { create: { academicYearId: yearRow.id, classId, status: v.leavingDate ? "LEFT" : "ACTIVE", createdById: user.id } } }
                  : {}),
              },
            });
          }
          await writeAudit(tx, {
            userId: user.id,
            action: "import.students",
            entity: "Student",
            summary: `Excel import: ${importable.length} students added, ${problems.length} rows skipped`,
            after: { file: file.name, rows: rows.length, imported: importable.length, skipped: problems.length },
          });
          return importable.length;
        },
        { timeout: 300_000, maxWait: 10_000 },
      );
      revalidatePath("/students");
      revalidatePath("/students/classes");
    }

    const report: ImportReport = { dryRun, total: rows.length, imported, problems };
    return {
      ok: true,
      report,
      message: dryRun
        ? `Check complete: ${importable.length} of ${rows.length} rows are ready to import${problems.length ? `, ${problems.length} need fixing` : ""}.`
        : `Imported ${imported} students${problems.length ? `; ${problems.length} rows were skipped (see below)` : ""}.`,
    };
  } catch (err) {
    return actionError(err);
  }
}
