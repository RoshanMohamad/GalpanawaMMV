import "server-only";
import { db } from "@/lib/db";
import type { CurrentUser } from "@/lib/auth/current-user";
import { eligibilitySummary, percent, qualifiesForAL, ruleForYear, scholarshipOutcome, subjectStats, summariseScholarship, AL_GRADES, OL_GRADES, type QualificationRule } from "@/lib/domain/nationalExams";
import { studentScope } from "@/lib/registry/scope";

const DEFAULT_RULE: QualificationRule = { minPasses: 6, minCredits: 3, requireFirstLanguage: true, requireMathematics: true };

export async function examYears(): Promise<number[]> {
  const rows = await db.$queryRaw<{ year: number }[]>`
    SELECT year FROM "ScholarshipResult" UNION SELECT year FROM "OLResult" UNION SELECT year FROM "ALResult" ORDER BY year DESC`;
  return rows.map((r) => r.year);
}

const classOf = (e: { class: { name: string; grade: { level: number } } }[]) => (e[0] ? `${e[0].class.grade.level}-${e[0].class.name}` : null);
const enrolmentsIn = (year: number) => ({ where: { academicYear: { year } }, include: { class: { include: { grade: true } } }, take: 1 }) as const;

export async function loadScholarship(user: CurrentUser, year: number) {
  const [rows, cutoffs] = await Promise.all([
    db.scholarshipResult.findMany({ where: { year, student: { deletedAt: null, ...studentScope(user) } }, include: { student: { include: { enrolments: enrolmentsIn(year) } } }, orderBy: [{ totalMarks: "desc" }, { indexNo: "asc" }] }),
    db.scholarshipCutoff.findMany({ where: { year } }),
  ]);
  const cut = new Map(cutoffs.map((c) => [`${c.district.toLowerCase()}|${c.medium}`, c.cutoff]));
  const list = rows.map((r) => {
    const cutoff = cut.get(`${r.district.toLowerCase()}|${r.medium}`) ?? null;
    return { id: r.id, studentId: r.studentId, admissionNo: r.student.admissionNo, name: r.student.fullName, indexNo: r.indexNo, total: r.totalMarks, district: r.district, medium: r.medium, cutoff, outcome: scholarshipOutcome(r.totalMarks, cutoff), className: classOf(r.student.enrolments) };
  });
  const byClass = new Map<string, { total: number; judged: number; passed: number }>();
  for (const r of list) {
    const k = r.className ?? "—";
    const c = byClass.get(k) ?? { total: 0, judged: 0, passed: 0 };
    c.total++;
    if (r.cutoff != null) c.judged++;
    if (r.outcome === "PASS") c.passed++;
    byClass.set(k, c);
  }
  return {
    list,
    summary: summariseScholarship(list.map((r) => ({ total: r.total, cutoff: r.cutoff }))),
    classes: [...byClass.entries()].map(([name, c]) => ({ name, ...c, passPercent: percent(c.passed, c.judged) })).sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true })),
    missingCutoffs: [...new Set(list.filter((r) => r.cutoff == null).map((r) => `${r.district} (${r.medium.toLowerCase()})`))],
  };
}

export async function loadRules(): Promise<(QualificationRule & { effectiveFromYear: number })[]> {
  const rows = await db.oLQualificationRule.findMany();
  return rows.map((r) => ({ effectiveFromYear: r.effectiveFromYear, minPasses: r.minPasses, minCredits: r.minCredits, requireFirstLanguage: r.requireFirstLanguage, requireMathematics: r.requireMathematics }));
}

export async function loadOL(user: CurrentUser, year: number) {
  const [rows, rules] = await Promise.all([
    db.oLResult.findMany({ where: { year, student: { deletedAt: null, ...studentScope(user) } }, include: { grades: true, student: { include: { enrolments: enrolmentsIn(year) } } }, orderBy: { indexNo: "asc" } }),
    loadRules(),
  ]);
  const rule = ruleForYear(rules, year) ?? { ...DEFAULT_RULE, effectiveFromYear: 0 };
  const list = rows.map((r) => ({ id: r.id, studentId: r.studentId, admissionNo: r.student.admissionNo, name: r.student.fullName, indexNo: r.indexNo, attempt: r.attempt, className: classOf(r.student.enrolments), grades: r.grades.map((g) => ({ subject: g.subject, grade: g.grade })), q: qualifiesForAL(r.grades, rule) }));
  const qualified = list.filter((r) => r.q.qualified).length;
  const byClass = new Map<string, { total: number; qualified: number }>();
  for (const r of list) {
    const k = r.className ?? "—";
    const c = byClass.get(k) ?? { total: 0, qualified: 0 };
    c.total++;
    if (r.q.qualified) c.qualified++;
    byClass.set(k, c);
  }
  return {
    list,
    rule,
    ruleIsDefault: ruleForYear(rules, year) === null,
    summary: { candidates: list.length, qualified, percent: percent(qualified, list.length) },
    subjects: subjectStats(list.map((r) => r.grades), OL_GRADES),
    classes: [...byClass.entries()].map(([name, c]) => ({ name, ...c, percent: percent(c.qualified, c.total) })).sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true })),
  };
}

export async function loadAL(user: CurrentUser, year: number) {
  const rows = await db.aLResult.findMany({ where: { year, student: { deletedAt: null, ...studentScope(user) } }, include: { grades: true, stream: true, student: true }, orderBy: [{ stream: { sortOrder: "asc" } }, { indexNo: "asc" }] });
  const list = rows.map((r) => ({ id: r.id, studentId: r.studentId, admissionNo: r.student.admissionNo, name: r.student.fullName, indexNo: r.indexNo, stream: r.stream.name, zScore: r.zScore == null ? null : Number(r.zScore), districtRank: r.districtRank, islandRank: r.islandRank, eligible: r.universityEligible, notes: r.universityNotes, grades: r.grades.map((g) => ({ subject: g.subject, grade: g.grade })) }));
  const streams = new Map<string, number>();
  for (const r of list) streams.set(r.stream, (streams.get(r.stream) ?? 0) + 1);
  return { list, eligibility: eligibilitySummary(list.map((r) => ({ universityEligible: r.eligible }))), subjects: subjectStats(list.map((r) => r.grades), AL_GRADES), streams: [...streams.entries()].map(([name, n]) => ({ name, n })) };
}

/** R-24: one row per exam year, from the same rules the yearly pages use. */
export async function loadTrends(user: CurrentUser, subject?: string) {
  const scope = { deletedAt: null, ...studentScope(user) };
  const [sch, cutoffs, ol, al, rules] = await Promise.all([
    db.scholarshipResult.findMany({ where: { student: scope }, select: { year: true, totalMarks: true, district: true, medium: true } }),
    db.scholarshipCutoff.findMany(),
    db.oLResult.findMany({ where: { student: scope }, include: { grades: true } }),
    db.aLResult.findMany({ where: { student: scope }, include: { grades: true }, }),
    loadRules(),
  ]);
  const cut = new Map(cutoffs.map((c) => [`${c.year}|${c.district.toLowerCase()}|${c.medium}`, c.cutoff]));
  const years = [...new Set([...sch.map((r) => r.year), ...ol.map((r) => r.year), ...al.map((r) => r.year)])].sort((a, b) => a - b);
  const subjectKeyOf = (s: string) => s.trim().toLowerCase();
  const wanted = subject ? subjectKeyOf(subject) : null;
  const rows = years.map((year) => {
    const s = summariseScholarship(sch.filter((r) => r.year === year).map((r) => ({ total: r.totalMarks, cutoff: cut.get(`${year}|${r.district.toLowerCase()}|${r.medium}`) ?? null })));
    const olYear = ol.filter((r) => r.year === year);
    const rule = ruleForYear(rules, year) ?? DEFAULT_RULE;
    const q = olYear.filter((r) => qualifiesForAL(r.grades, rule).qualified).length;
    const alYear = al.filter((r) => r.year === year);
    const e = eligibilitySummary(alYear.map((r) => ({ universityEligible: r.universityEligible })));
    const pick = (g: { subject: string; grade: string }[]) => (wanted ? g.filter((x) => subjectKeyOf(x.subject) === wanted) : []);
    const olSub = subjectStats(olYear.map((r) => pick(r.grades)), OL_GRADES)[0];
    const alSub = subjectStats(alYear.map((r) => pick(r.grades)), AL_GRADES)[0];
    return {
      year,
      scholarship: { candidates: s.candidates, passed: s.passed, passPercent: s.passPercent },
      ol: { candidates: olYear.length, qualified: q, percent: percent(q, olYear.length) },
      al: { candidates: alYear.length, eligible: e.eligible, percent: e.percent },
      olSubject: olSub ? { sat: olSub.sat, percent: olSub.passPercent } : null,
      alSubject: alSub ? { sat: alSub.sat, percent: alSub.passPercent } : null,
    };
  });
  const names = new Set<string>();
  for (const r of ol) for (const g of r.grades) names.add(g.subject.trim());
  for (const r of al) for (const g of r.grades) names.add(g.subject.trim());
  const seen = new Map<string, string>();
  for (const n of names) if (!seen.has(n.toLowerCase())) seen.set(n.toLowerCase(), n);
  return { rows, subjects: [...seen.values()].sort((a, b) => a.localeCompare(b)) };
}
