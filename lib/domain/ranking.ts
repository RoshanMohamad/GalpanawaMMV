/**
 * Class ranking (CLAUDE.md §4, R-17/R-18). Pure functions.
 * - Rank by total marks, standard competition ranking: ties share a rank (1, 2, 2, 4).
 * - "AB" (absent) is stored separately from 0. ⚠ Default policy: average = total ÷ subjects actually sat,
 *   and students with any AB are flagged.
 */

export type SubjectMark = { subjectId: string; mark: number | null }; // null = AB

export type StudentMarks = { studentId: string; marks: readonly SubjectMark[] };

export type RankedStudent = {
  studentId: string;
  total: number;
  sat: number;
  absentCount: number;
  average: number | null; // null when the student sat no subjects
  rank: number;
  hasAbsent: boolean;
};

export function summarise(student: StudentMarks): Omit<RankedStudent, "rank"> {
  let total = 0;
  let sat = 0;
  let absentCount = 0;
  for (const { mark } of student.marks) {
    if (mark === null) {
      absentCount++;
      continue;
    }
    total += mark;
    sat++;
  }
  return {
    studentId: student.studentId,
    total: roundMark(total),
    sat,
    absentCount,
    average: sat ? Math.round((total / sat) * 10) / 10 : null,
    hasAbsent: absentCount > 0,
  };
}

/** Rank students by total, highest first. Ties share a rank; the next rank skips (1, 2, 2, 4). */
export function rankByTotal(students: readonly StudentMarks[]): RankedStudent[] {
  const rows = students.map(summarise).sort((a, b) => b.total - a.total || a.studentId.localeCompare(b.studentId));
  const ranked: RankedStudent[] = [];
  rows.forEach((row, i) => {
    const rank = i > 0 && row.total === rows[i - 1].total ? ranked[i - 1].rank : i + 1;
    ranked.push({ ...row, rank });
  });
  return ranked;
}

/** Class subject average = mean of non-absent marks for that subject (R-18). */
export function subjectAverage(marks: readonly (number | null)[]): number | null {
  const sat = marks.filter((m): m is number => m !== null);
  if (sat.length === 0) return null;
  return Math.round((sat.reduce((a, b) => a + b, 0) / sat.length) * 10) / 10;
}

/** "1st", "2nd", "3rd", "4th", "11th", "12th", "13th", "21st"… */
export function ordinal(n: number): string {
  const mod100 = n % 100;
  if (mod100 >= 11 && mod100 <= 13) return `${n}th`;
  switch (n % 10) {
    case 1:
      return `${n}st`;
    case 2:
      return `${n}nd`;
    case 3:
      return `${n}rd`;
    default:
      return `${n}th`;
  }
}

function roundMark(n: number): number {
  return Math.round(n * 10) / 10;
}
