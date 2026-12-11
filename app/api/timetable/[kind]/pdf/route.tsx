import { renderToBuffer } from "@react-pdf/renderer";
import { getCurrentUser } from "@/lib/auth/current-user";
import { can } from "@/lib/auth/permissions";
import { periodsFor } from "@/lib/domain/timetable";
import { classLabel, loadClasses, loadRules, loadSlots, resolveYear, staffName } from "@/lib/timetable/queries";
import { db } from "@/lib/db";
import { MasterPdf, TimetablePdf, type PdfCell } from "@/lib/reports/pdf/Timetable";

const pdf = (buf: Buffer, name: string) => new Response(new Uint8Array(buf), { headers: { "Content-Type": "application/pdf", "Content-Disposition": `inline; filename="${name}.pdf"`, "Cache-Control": "no-store" } });

/** R-07, R-08, R-09: teacher, class and master timetable printouts. */
export async function GET(req: Request, ctx: RouteContext<"/api/timetable/[kind]/pdf">) {
  const user = await getCurrentUser();
  if (!user || user.mustChangePassword || !can(user.role, "timetable.view")) return new Response("Forbidden", { status: 403 });
  const { kind } = await ctx.params;
  const url = new URL(req.url);
  const year = await resolveYear(url.searchParams.get("year") ?? undefined);
  if (!year) return new Response("No academic year", { status: 404 });
  const rules = await loadRules();
  const id = url.searchParams.get("id") ?? "";

  if (kind === "class") {
    const cls = (await loadClasses(year.id)).find((c) => c.id === id);
    if (!cls) return new Response("Not found", { status: 404 });
    const { days, periods } = periodsFor(rules, year.year, cls.grade.level);
    const slots = await loadSlots(year.id, { classId: id });
    const cells: Record<string, PdfCell> = {};
    for (const s of slots) cells[`${s.day}-${s.period}`] = { a: s.subject.name, b: `${staffName(s.staff)}${s.room ? ` / ${s.room}` : ""}` };
    return pdf(await renderToBuffer(<TimetablePdf title={`Class timetable ${classLabel(cls)}`} subtitle={`${year.year}`} days={days} periods={periods} cells={cells} note={cls.classTeacher ? `Class teacher: ${cls.classTeacher.fullName}` : undefined} />), `timetable-${classLabel(cls)}-${year.year}`);
  }
  if (kind === "teacher") {
    const staff = await db.staff.findFirst({ where: { id, deletedAt: null } });
    if (!staff) return new Response("Not found", { status: 404 });
    const slots = await loadSlots(year.id, { staffId: id });
    const days = 5;
    const periods = Math.max(8, ...slots.map((s) => s.period));
    const cells: Record<string, PdfCell> = {};
    for (const s of slots) cells[`${s.day}-${s.period}`] = { a: `${s.class.grade.level}-${s.class.name}`, b: `${s.subject.name}${s.room ? ` / ${s.room}` : ""}` };
    const assigned = await db.teachingAssignment.aggregate({ _sum: { periodsPerWeek: true }, where: { academicYearId: year.id, staffId: id } });
    const total = days * periods;
    return pdf(await renderToBuffer(<TimetablePdf title={`Teacher timetable - ${staff.fullName}`} subtitle={`${year.year}`} days={days} periods={periods} cells={cells} note={`Periods per week: ${assigned._sum.periodsPerWeek ?? 0}. Free/relief periods: ${Math.max(total - (assigned._sum.periodsPerWeek ?? 0), 0)} of ${total}.`} />), `timetable-${staff.staffNo}-${year.year}`);
  }
  if (kind === "master") {
    const classes = await loadClasses(year.id);
    const slots = await loadSlots(year.id);
    const days = 5;
    const periods = Math.max(8, ...classes.map((c) => periodsFor(rules, year.year, c.grade.level).periods));
    const rows = classes.map((c) => ({ label: classLabel(c), cells: Object.fromEntries(slots.filter((s) => s.classId === c.id).map((s) => [`${s.day}-${s.period}`, s.subject.code])) }));
    return pdf(await renderToBuffer(<MasterPdf subtitle={`${year.year}`} rows={rows} days={days} periods={periods} />), `master-timetable-${year.year}`);
  }
  return new Response("Not found", { status: 404 });
}
