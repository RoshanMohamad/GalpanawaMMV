/**
 * Term-exam class sheet (R-16–R-20). Pure: ranks, averages, grades and distributions for one class and term.
 * Reads the grading and ranking rules in grading.ts / ranking.ts; nothing here touches the DB or the browser.
 */
import { DEFAULT_GRADE_SCALE, gradeDistribution, gradeFor, type GradeBand } from "./grading";
import { rankByTotal, subjectAverage } from "./ranking";

/** A cell the clerk has filled: a mark, or absent (AB). A missing cell is "not entered yet". */
export type Cell = { mark: number | null; absent: boolean };

export type MarkInput =
  | { kind: "blank" }
  | { kind: "absent" }
  | { kind: "mark"; mark: number }
  | { kind: "invalid"; reason: string };

/** What a user types in the grid: "", "AB" / "A", or a mark 0–100 with at most one decimal. */
export function parseMarkInput(raw: string): MarkInput {
  const s = raw.trim();
  if (s === "") return { kind: "blank" };
  if (/^(ab|a)$/i.test(s)) return { kind: "absent" };
  if (!/^\d{1,3}(\.\d)?$/.test(s)) return { kind: "invalid", reason: "Enter a mark from 0 to 100, or AB for absent" };
  const mark = Number(s);
  if (mark > 100) return { kind: "invalid", reason: "A mark cannot be more than 100" };
  return { kind: "mark", mark };
}

export type SheetStudent = {
  id: string;
  /** Subjects this student sits (optional subjects only if chosen). */
  subjectIds: readonly string[];
  /** Entered cells keyed by subject id. */
  cells: Readonly<Record<string, Cell | undefined>>;
};

export type StudentResult = {
  total: number;
  average: number | null;
  sat: number;
  absentCount: number;
  hasAbsent: boolean;
  entered: number;
  expected: number;
  /** True when every subject the student sits has an entry (a mark or AB). */
  complete: boolean;
  /** null until the student has at least one entry. */
  rank: number | null;
  grades: Record<string, string | null>;
  /** Subjects graded below the lowest pass grade (W). */
  failedSubjects: string[];
};

export type SubjectStat = {
  average: number | null;
  sat: number;
  absent: number;
  counts: Record<string, number>;
  percents: Record<string, number>;
  passRate: number;
};

export type SheetResult = {
  results: Map<string, StudentResult>;
  /** Student ids best rank first, then unranked students in the given order. */
  order: string[];
  subjects: Record<string, SubjectStat>;
  incomplete: number;
  grades: string[];
};

export function buildSheet(students: readonly SheetStudent[], subjectIds: readonly string[], scale: readonly GradeBand[] = DEFAULT_GRADE_SCALE): SheetResult {
  const lowest = [...scale].sort((a, b) => a.minMark - b.minMark)[0]?.grade;
  const entries = students.map((s) => {
    const marks = s.subjectIds.flatMap((subjectId) => {
      const c = s.cells[subjectId];
      return c ? [{ subjectId, mark: c.absent ? null : c.mark }] : [];
    });
    return { id: s.id, marks, expected: s.subjectIds.length };
  });

  const ranked = rankByTotal(entries.filter((e) => e.marks.length > 0).map((e) => ({ studentId: e.id, marks: e.marks })));
  const byId = new Map(ranked.map((r) => [r.studentId, r]));

  const results = new Map<string, StudentResult>();
  for (const e of entries) {
    const r = byId.get(e.id);
    const grades: Record<string, string | null> = {};
    for (const m of e.marks) grades[m.subjectId] = gradeFor(m.mark, scale);
    results.set(e.id, {
      total: r?.total ?? 0,
      average: r?.average ?? null,
      sat: r?.sat ?? 0,
      absentCount: r?.absentCount ?? 0,
      hasAbsent: r?.hasAbsent ?? false,
      entered: e.marks.length,
      expected: e.expected,
      complete: e.marks.length === e.expected && e.expected > 0,
      rank: r?.rank ?? null,
      grades,
      failedSubjects: Object.entries(grades).filter(([, g]) => g !== null && g === lowest).map(([id]) => id),
    });
  }

  const subjects: Record<string, SubjectStat> = {};
  for (const subjectId of subjectIds) {
    const cells = students.flatMap((s) => (s.subjectIds.includes(subjectId) ? [s.cells[subjectId]] : []));
    const entered = cells.filter((c): c is Cell => c !== undefined);
    const marks = entered.map((c) => (c.absent ? null : c.mark));
    const dist = gradeDistribution(marks, scale);
    subjects[subjectId] = {
      average: subjectAverage(marks),
      sat: dist.sat,
      absent: entered.filter((c) => c.absent).length,
      counts: dist.counts,
      percents: dist.percents,
      passRate: dist.passRate,
    };
  }

  const order = [...ranked.map((r) => r.studentId), ...entries.filter((e) => !byId.has(e.id)).map((e) => e.id)];
  return {
    results,
    order,
    subjects,
    incomplete: [...results.values()].filter((r) => !r.complete).length,
    grades: [...scale].sort((a, b) => b.minMark - a.minMark).map((b) => b.grade),
  };
}

// ───────────── Progress across terms (R-20) ─────────────

export type TermSnapshot = { total: number; average: number | null; rank: number | null; failedCount: number };

export type ProgressRow = {
  id: string;
  terms: Record<1 | 2 | 3, TermSnapshot | null>;
  /** Positive = moved up the class order since the previous term with a rank. */
  rankChange: number | null;
  /** Average mark change since the previous term. */
  averageChange: number | null;
};

export function buildProgress(studentIds: readonly string[], perTerm: Partial<Record<1 | 2 | 3, SheetResult>>): ProgressRow[] {
  return studentIds.map((id) => {
    const terms = { 1: null, 2: null, 3: null } as ProgressRow["terms"];
    for (const n of [1, 2, 3] as const) {
      const r = perTerm[n]?.results.get(id);
      terms[n] = r && r.entered > 0 ? { total: r.total, average: r.average, rank: r.rank, failedCount: r.failedSubjects.length } : null;
    }
    const seen = ([1, 2, 3] as const).map((n) => terms[n]).filter((t): t is TermSnapshot => t !== null);
    const [prev, last] = seen.length >= 2 ? [seen[seen.length - 2], seen[seen.length - 1]] : [null, null];
    return {
      id,
      terms,
      rankChange: prev && last && prev.rank !== null && last.rank !== null ? prev.rank - last.rank : null,
      averageChange: prev && last && prev.average !== null && last.average !== null ? Math.round((last.average - prev.average) * 10) / 10 : null,
    };
  });
}

/** Latest term with data, used to pick "top achievers" and "needs support". */
export function latestTerm(p: Partial<Record<1 | 2 | 3, SheetResult>>): 1 | 2 | 3 | null {
  for (const n of [3, 2, 1] as const) {
    const r = p[n];
    if (r && [...r.results.values()].some((x) => x.entered > 0)) return n;
  }
  return null;
}

/** Top `n` by class rank in a term (ties at the cut-off are all included). */
export function topAchievers(r: SheetResult, n = 5): string[] {
  const ranked = [...r.results.entries()].filter(([, x]) => x.rank !== null);
  return ranked.filter(([, x]) => (x.rank as number) <= n).sort((a, b) => (a[1].rank as number) - (b[1].rank as number)).map(([id]) => id);
}

/** Students graded W in at least `minSubjects` subjects, worst first. Needs remedial support. */
export function needsSupport(r: SheetResult, minSubjects = 1): string[] {
  return [...r.results.entries()]
    .filter(([, x]) => x.failedSubjects.length >= minSubjects)
    .sort((a, b) => b[1].failedSubjects.length - a[1].failedSubjects.length || (a[1].average ?? 0) - (b[1].average ?? 0))
    .map(([id]) => id);
}
