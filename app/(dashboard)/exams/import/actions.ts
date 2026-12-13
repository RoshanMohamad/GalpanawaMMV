"use server";

import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { writeAudit } from "@/lib/audit";
import { actionError, UserFacingError } from "@/lib/actions";
import { authorize } from "@/lib/auth/current-user";
import { findDuplicateKeys } from "@/lib/domain/staffImportRows";
import { MARKS_FIXED_COLUMNS, markText, matchSubjectHeaders, parseMarksRow, type MarksImportRow } from "@/lib/domain/marksImportRows";
import { MARKS_IGNORED_COLUMNS, readSheet } from "@/lib/reports/excel/registryImport";
import { count, MAX_IMPORT_ROWS, readUpload, safeRead } from "@/lib/importUpload";
import type { ExcelImportReport, ExcelImportState } from "@/components/forms/ExcelImportForm";

type PlannedMark = { subjectId: string; subjectName: string; mark: number | null; absent: boolean };
type PlannedRow = { admissionNo: string; enrolmentId: string; yearId: string; year: number; term: number; classLabel: string; marks: PlannedMark[]; addOptional: string[] };

const markKey = (termId: string, enrolmentId: string, subjectId: string) => `${termId}|${enrolmentId}|${subjectId}`;

/**
 * R-35: import term-exam marks from the wide template (one row per student per term, one column per subject).
 * A row with any problem is skipped whole. Changes to existing marks are audited one by one (R-36), like the marks grid.
 */
export async function importMarks(_prev: ExcelImportState, fd: FormData): Promise<ExcelImportState> {
  try {
    const user = await authorize("admin.import");
    const upload = await readUpload(fd);
    const { rows, extraHeaders } = await safeRead(() =>
      readSheet(upload.buffer, { columns: MARKS_FIXED_COLUMNS, keyColumn: "admissionNo", extras: true, ignore: MARKS_IGNORED_COLUMNS }),
    );
    if (rows.length === 0) throw new UserFacingError("No mark rows found. Row 1 must have admissionNo, year, term and subject columns.");
    if (rows.length > MAX_IMPORT_ROWS) throw new UserFacingError(`Too many rows (${rows.length}). Import at most ${MAX_IMPORT_ROWS} at a time.`);
    if (extraHeaders.length === 0) throw new UserFacingError("No subject columns found after admissionNo, year and term.");

    const subjects = await db.subject.findMany({ where: { deletedAt: null }, select: { id: true, code: true, name: true, gradeFrom: true, gradeTo: true, isOptional: true } });
    const { matched, unknown } = matchSubjectHeaders(extraHeaders, subjects);
    if (unknown.length) {
      throw new UserFacingError(`These columns do not match a subject code or name: ${unknown.join(", ")}. Check Settings › Subjects, or remove the columns.`);
    }
    const subjectById = new Map(subjects.map((s) => [s.id, s]));

    const problems: ExcelImportReport["problems"] = [];
    const parsed: { rowNumber: number; value: MarksImportRow }[] = [];
    let emptyRows = 0;
    for (const r of rows) {
      const res = parseMarksRow(r.raw, r.extra);
      if (!res.ok) problems.push({ row: r.rowNumber, key: String(r.raw.admissionNo ?? ""), messages: res.errors });
      else if (res.value.marks.length === 0) emptyRows++;
      else parsed.push({ rowNumber: r.rowNumber, value: res.value });
    }
    const dupes = findDuplicateKeys(
      parsed.map((p) => ({ rowNumber: p.rowNumber, key: `${p.value.admissionNo} (${p.value.year} term ${p.value.term})` })),
      "Admission no",
    );

    const years = [...new Set(parsed.map((p) => p.value.year))];
    const [students, terms] = await Promise.all([
      db.student.findMany({
        where: { admissionNo: { in: [...new Set(parsed.map((p) => p.value.admissionNo))] }, deletedAt: null },
        select: {
          admissionNo: true,
          enrolments: {
            where: { academicYear: { year: { in: years } }, class: { deletedAt: null } },
            select: { id: true, academicYearId: true, academicYear: { select: { year: true } }, class: { select: { name: true, grade: { select: { level: true } } } }, subjects: { select: { subjectId: true } } },
          },
        },
      }),
      db.term.findMany({ where: { academicYear: { year: { in: years } } }, select: { id: true, number: true, marksLockedAt: true, academicYear: { select: { year: true } } } }),
    ]);
    const studentByAdm = new Map(students.map((s) => [s.admissionNo, s]));
    const termByKey = new Map(terms.map((t) => [`${t.academicYear.year}|${t.number}`, t]));

    const planned: PlannedRow[] = [];
    for (const { rowNumber, value: v } of parsed) {
      const msgs: string[] = [];
      const dup = dupes.get(rowNumber);
      if (dup) msgs.push(dup);
      const student = studentByAdm.get(v.admissionNo);
      const enrolment = student?.enrolments.find((e) => e.academicYear.year === v.year);
      if (!student) msgs.push(`No student with admission no ${v.admissionNo}`);
      else if (!enrolment) msgs.push(`${v.admissionNo} is not in any class in ${v.year}. Add the enrolment (or import the student) first.`);
      if (termByKey.get(`${v.year}|${v.term}`)?.marksLockedAt) msgs.push(`Term ${v.term} ${v.year} marks are locked. Ask the Principal to unlock them.`);

      const marks: PlannedMark[] = [];
      const addOptional: string[] = [];
      if (enrolment) {
        const level = enrolment.class.grade.level;
        const chosen = new Set(enrolment.subjects.map((s) => s.subjectId));
        for (const m of v.marks) {
          const s = subjectById.get(matched.get(m.header)!)!;
          if (level < s.gradeFrom || level > s.gradeTo) {
            msgs.push(`${s.name} is not taught in grade ${level}`);
            continue;
          }
          if (s.isOptional && !chosen.has(s.id)) addOptional.push(s.id);
          marks.push({ subjectId: s.id, subjectName: s.name, mark: m.mark, absent: m.absent });
        }
      }
      if (msgs.length || !enrolment) {
        problems.push({ row: rowNumber, key: v.admissionNo, messages: msgs });
        continue;
      }
      planned.push({
        admissionNo: v.admissionNo,
        enrolmentId: enrolment.id,
        yearId: enrolment.academicYearId,
        year: v.year,
        term: v.term,
        classLabel: `${enrolment.class.grade.level}-${enrolment.class.name}`,
        marks,
        addOptional,
      });
    }
    problems.sort((a, b) => a.row - b.row);
    const markCount = planned.reduce((n, p) => n + p.marks.length, 0);
    const skippedNote = `${problems.length ? `; ${count(problems.length, "row")} ${problems.length === 1 ? "needs" : "need"} fixing` : ""}${emptyRows ? `; ${count(emptyRows, "row")} had no marks and ${emptyRows === 1 ? "was" : "were"} ignored` : ""}`;

    if (upload.dryRun || planned.length === 0) {
      // Preview how many saved marks would be replaced, using terms that already exist.
      const existingTermIds = [...new Set(planned.map((p) => termByKey.get(`${p.year}|${p.term}`)?.id).filter((id): id is string => !!id))];
      const existing = existingTermIds.length
        ? await db.examMark.findMany({ where: { termId: { in: existingTermIds }, enrolmentId: { in: planned.map((p) => p.enrolmentId) } }, select: { termId: true, enrolmentId: true, subjectId: true, mark: true, isAbsent: true } })
        : [];
      const before = new Map(existing.map((m) => [markKey(m.termId, m.enrolmentId, m.subjectId), { mark: m.mark === null ? null : Number(m.mark), absent: m.isAbsent }]));
      let changes = 0;
      for (const p of planned) {
        const termId = termByKey.get(`${p.year}|${p.term}`)?.id;
        if (!termId) continue;
        for (const m of p.marks) {
          const b = before.get(markKey(termId, p.enrolmentId, m.subjectId));
          if (b && markText(b) !== markText(m)) changes++;
        }
      }
      return {
        ok: true,
        report: { dryRun: true, total: rows.length, imported: 0, problems },
        message: upload.dryRun
          ? `Check complete: ${planned.length} of ${count(rows.length, "row")} (${count(markCount, "mark")}) ready to import${changes ? `, replacing ${count(changes, "saved mark")} that ${changes === 1 ? "differs" : "differ"}` : ""}${skippedNote}.`
          : `Nothing to import${skippedNote}.`,
      };
    }

    const result = await db.$transaction(
      async (tx) => {
        const termIds = new Map<string, string>();
        for (const p of planned) {
          const k = `${p.yearId}|${p.term}`;
          if (termIds.has(k)) continue;
          const t = await tx.term.upsert({ where: { academicYearId_number: { academicYearId: p.yearId, number: p.term } }, create: { academicYearId: p.yearId, number: p.term }, update: {} });
          if (t.marksLockedAt) throw new UserFacingError(`Term ${p.term} ${p.year} was locked while importing. Nothing was saved.`);
          termIds.set(k, t.id);
        }
        const existing = await tx.examMark.findMany({
          where: { termId: { in: [...termIds.values()] }, enrolmentId: { in: planned.map((p) => p.enrolmentId) } },
          select: { id: true, termId: true, enrolmentId: true, subjectId: true, mark: true, isAbsent: true },
        });
        const before = new Map(existing.map((m) => [markKey(m.termId, m.enrolmentId, m.subjectId), m]));

        const optional = planned.flatMap((p) => p.addOptional.map((subjectId) => ({ enrolmentId: p.enrolmentId, subjectId })));
        if (optional.length) await tx.studentSubject.createMany({ data: optional, skipDuplicates: true });

        const creates: { termId: string; enrolmentId: string; subjectId: string; mark: number | null; isAbsent: boolean; updatedById: string }[] = [];
        let changed = 0;
        let unchanged = 0;
        for (const p of planned) {
          const termId = termIds.get(`${p.yearId}|${p.term}`)!;
          for (const m of p.marks) {
            const b = before.get(markKey(termId, p.enrolmentId, m.subjectId));
            const data = { mark: m.absent ? null : m.mark, isAbsent: m.absent, updatedById: user.id };
            if (!b) {
              creates.push({ termId, enrolmentId: p.enrolmentId, subjectId: m.subjectId, ...data });
              continue;
            }
            const beforeText = markText({ mark: b.mark === null ? null : Number(b.mark), absent: b.isAbsent });
            const afterText = markText(m);
            if (beforeText === afterText) {
              unchanged++;
              continue;
            }
            await tx.examMark.update({ where: { id: b.id }, data });
            await writeAudit(tx, {
              userId: user.id,
              action: "marks.update",
              entity: "ExamMark",
              entityId: b.id,
              summary: `${p.classLabel} ${p.year} term ${p.term}: ${p.admissionNo} ${m.subjectName} ${beforeText || "blank"} → ${afterText} (Excel import)`,
              before: { mark: beforeText },
              after: { mark: afterText },
            });
            changed++;
          }
        }
        if (creates.length) await tx.examMark.createMany({ data: creates });
        await writeAudit(tx, {
          userId: user.id,
          action: "import.marks",
          entity: "ExamMark",
          summary: `Excel import: ${count(creates.length, "mark")} added, ${changed} changed, ${count(problems.length, "row")} skipped`,
          after: { file: upload.name, rows: rows.length, added: creates.length, changed, unchanged, optionalSubjectsAdded: optional.length, skipped: problems.length },
        });
        return { added: creates.length, changed, unchanged };
      },
      { timeout: 300_000, maxWait: 10_000 },
    );
    revalidatePath("/exams", "layout");

    return {
      ok: true,
      report: { dryRun: false, total: rows.length, imported: planned.length, problems },
      message: `Imported ${count(planned.length, "row")}: ${count(result.added, "new mark")}, ${result.changed} changed, ${result.unchanged} already the same${skippedNote}.`,
    };
  } catch (err) {
    return actionError(err);
  }
}
