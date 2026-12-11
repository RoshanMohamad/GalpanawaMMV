import { getCurrentUser } from "@/lib/auth/current-user";
import { can } from "@/lib/auth/permissions";
import { loadClassTerm } from "@/lib/exams/sheet";
import { buildMarkSheetXlsx } from "@/lib/reports/excel/markSheet";

export async function GET(_req: Request, ctx: RouteContext<"/api/exams/[classId]/[term]/xlsx">) {
  const user = await getCurrentUser();
  if (!user || user.mustChangePassword || !can(user.role, "marks.enter")) return new Response("Forbidden", { status: 403 });
  const { classId, term } = await ctx.params;
  const data = await loadClassTerm({ user, classId, termNumber: Number(term) });
  if (!data) return new Response("Not found", { status: 404 });
  const file = await buildMarkSheetXlsx(data);
  return new Response(new Uint8Array(file), {
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": `attachment; filename="marksheet-${data.cls.label}-${data.cls.year}-T${data.term.number}.xlsx"`,
      "Cache-Control": "no-store",
    },
  });
}
