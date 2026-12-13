import { getCurrentUser } from "@/lib/auth/current-user";
import { can } from "@/lib/auth/permissions";
import { db } from "@/lib/db";
import { buildMarksTemplate, type MarksTemplateInput } from "@/lib/reports/excel/registryImport";

/** Marks import template. With ?classId=&term= it is prefilled with that class's students and subjects. */
export async function GET(req: Request) {
  const user = await getCurrentUser();
  if (!user || user.mustChangePassword || !can(user.role, "admin.import")) return new Response("Forbidden", { status: 403 });
  const url = new URL(req.url);
  const classId = url.searchParams.get("classId");
  const term = Number(url.searchParams.get("term")) || 1;
  if (![1, 2, 3].includes(term)) return new Response("Term must be 1, 2 or 3", { status: 400 });

  let input: MarksTemplateInput;
  let filename = "marks-import-template.xlsx";
  if (classId) {
    const cls = await db.class.findFirst({
      where: { id: classId, deletedAt: null },
      include: {
        grade: true,
        academicYear: true,
        enrolments: { where: { student: { deletedAt: null } }, include: { student: true, subjects: true }, orderBy: { student: { fullName: "asc" } } },
      },
    });
    if (!cls) return new Response("Class not found", { status: 404 });
    const chosen = new Set(cls.enrolments.flatMap((e) => e.subjects.map((s) => s.subjectId)));
    const subjects = await db.subject.findMany({
      where: { deletedAt: null, gradeFrom: { lte: cls.grade.level }, gradeTo: { gte: cls.grade.level } },
      orderBy: [{ isOptional: "asc" }, { name: "asc" }],
    });
    input = {
      subjects: subjects.filter((s) => !s.isOptional || chosen.has(s.id)),
      prefill: { year: cls.academicYear.year, term, students: cls.enrolments.map((e) => ({ admissionNo: e.student.admissionNo, name: e.student.nameWithInitials })) },
    };
    filename = `marks-${cls.grade.level}-${cls.name}-${cls.academicYear.year}-term${term}.xlsx`;
  } else {
    input = { subjects: await db.subject.findMany({ where: { deletedAt: null }, orderBy: [{ gradeFrom: "asc" }, { name: "asc" }] }) };
  }
  const file = await buildMarksTemplate(input);
  return new Response(new Uint8Array(file), {
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": `attachment; filename="${filename.replace(/[^\w.-]/g, "_")}"`,
      "Cache-Control": "no-store",
    },
  });
}
