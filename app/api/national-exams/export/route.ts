import { getCurrentUser } from "@/lib/auth/current-user";
import { can } from "@/lib/auth/permissions";
import { loadAL, loadOL, loadScholarship, loadTrends } from "@/lib/national/queries";
import { buildTableXlsx } from "@/lib/reports/excel/nationalImport";

const xlsx = (b: Buffer, name: string) => new Response(new Uint8Array(b), { headers: { "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", "Content-Disposition": `attachment; filename="${name}.xlsx"`, "Cache-Control": "no-store" } });

/** Excel copy of a national exam page (same server queries as the screens, same student scope). */
export async function GET(req: Request) {
  const user = await getCurrentUser();
  if (!user || user.mustChangePassword || !can(user.role, "nationalExams.view")) return new Response("Forbidden", { status: 403 });
  const p = new URL(req.url).searchParams;
  const kind = p.get("kind");
  const year = Number(p.get("year")) || new Date().getFullYear();

  if (kind === "scholarship") {
    const d = await loadScholarship(user, year);
    return xlsx(await buildTableXlsx("Scholarship", ["Index no", "Admission no", "Student", "Class", "Marks /200", "District", "Medium", "Cut-off", "Result"], d.list.map((r) => [r.indexNo, r.admissionNo, r.name, r.className, r.total, r.district, r.medium, r.cutoff, r.outcome === "PASS" ? "Pass" : r.outcome === "BELOW" ? "Below cut-off" : "No cut-off"])), `scholarship-${year}`);
  }
  if (kind === "ol" || kind === "al") {
    const subjects = new Map<string, string>();
    const d = kind === "ol" ? await loadOL(user, year) : await loadAL(user, year);
    for (const r of d.list) for (const g of r.grades) if (!subjects.has(g.subject.toLowerCase())) subjects.set(g.subject.toLowerCase(), g.subject);
    const cols = [...subjects.values()].sort();
    const grade = (r: { grades: { subject: string; grade: string }[] }) => cols.map((c) => r.grades.find((g) => g.subject.toLowerCase() === c.toLowerCase())?.grade ?? "");
    if (kind === "ol") {
      const o = d as Awaited<ReturnType<typeof loadOL>>;
      return xlsx(await buildTableXlsx("O-L", ["Index no", "Admission no", "Student", "Class", "Attempt", "Passes", "Credits", "A/L qualification", "Reason", ...cols], o.list.map((r) => [r.indexNo, r.admissionNo, r.name, r.className, r.attempt, r.q.passes, r.q.credits, r.q.qualified ? "Qualified" : "Not qualified", r.q.reasons.join("; "), ...grade(r)])), `ol-${year}`);
    }
    const a = d as Awaited<ReturnType<typeof loadAL>>;
    return xlsx(await buildTableXlsx("A-L", ["Index no", "Admission no", "Student", "Stream", "Z-score", "District rank", "Island rank", "University eligible", "Notes", ...cols], a.list.map((r) => [r.indexNo, r.admissionNo, r.name, r.stream, r.zScore, r.districtRank, r.islandRank, r.eligible == null ? "" : r.eligible ? "Yes" : "No", r.notes, ...grade(r)])), `al-${year}`);
  }
  if (kind === "trends") {
    const subject = p.get("subject") || undefined;
    const t = await loadTrends(user, subject);
    const head = ["Year", "Scholarship candidates", "Scholarship passed", "Scholarship pass %", "O/L candidates", "O/L qualified", "O/L qualified %", "A/L candidates", "A/L eligible", "A/L eligible %"];
    if (subject) head.push(`${subject} O/L sat`, `${subject} O/L pass %`, `${subject} A/L sat`, `${subject} A/L pass %`);
    return xlsx(await buildTableXlsx("Trends", head, t.rows.map((r) => [r.year, r.scholarship.candidates, r.scholarship.passed, r.scholarship.passPercent, r.ol.candidates, r.ol.qualified, r.ol.percent, r.al.candidates, r.al.eligible, r.al.percent, ...(subject ? [r.olSubject?.sat ?? null, r.olSubject?.percent ?? null, r.alSubject?.sat ?? null, r.alSubject?.percent ?? null] : [])])), "national-exam-trends");
  }
  return new Response("Unknown export", { status: 400 });
}
