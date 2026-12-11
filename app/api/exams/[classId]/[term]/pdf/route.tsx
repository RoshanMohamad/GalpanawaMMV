import { renderToBuffer } from "@react-pdf/renderer";
import { getCurrentUser } from "@/lib/auth/current-user";
import { can } from "@/lib/auth/permissions";
import { loadClassTerm } from "@/lib/exams/sheet";
import { MarkSheetPdf } from "@/lib/reports/pdf/MarkSheet";

export async function GET(_req: Request, ctx: RouteContext<"/api/exams/[classId]/[term]/pdf">) {
  const user = await getCurrentUser();
  if (!user || user.mustChangePassword || !can(user.role, "marks.enter")) return new Response("Forbidden", { status: 403 });
  const { classId, term } = await ctx.params;
  const data = await loadClassTerm({ user, classId, termNumber: Number(term) });
  if (!data) return new Response("Not found", { status: 404 });
  const pdf = await renderToBuffer(<MarkSheetPdf data={data} />);
  return new Response(new Uint8Array(pdf), {
    headers: { "Content-Type": "application/pdf", "Content-Disposition": `inline; filename="marksheet-${data.cls.label}-${data.cls.year}-T${data.term.number}.pdf"`, "Cache-Control": "no-store" },
  });
}
