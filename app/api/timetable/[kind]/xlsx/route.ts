import { getCurrentUser } from "@/lib/auth/current-user";
import { can } from "@/lib/auth/permissions";
import { loadTimetablePrint, safeFilename } from "@/lib/timetable/print";
import { buildTimetableXlsx } from "@/lib/reports/excel/timetable";

/** R-34: teacher, class and master timetables as Excel (same data as the PDF). */
export async function GET(req: Request, ctx: RouteContext<"/api/timetable/[kind]/xlsx">) {
  const user = await getCurrentUser();
  if (!user || user.mustChangePassword || !can(user.role, "timetable.view")) return new Response("Forbidden", { status: 403 });
  const { kind } = await ctx.params;
  const t = await loadTimetablePrint(kind, new URL(req.url).searchParams);
  if (!t) return new Response("Not found", { status: 404 });
  const buf = await buildTimetableXlsx(t);
  return new Response(new Uint8Array(buf), {
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": `attachment; filename="${safeFilename(t.filename)}.xlsx"`,
      "Cache-Control": "no-store",
    },
  });
}
