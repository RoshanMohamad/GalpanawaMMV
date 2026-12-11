/**
 * Year-end promotion rules (R-02). Pure functions; the server action applies the plan in a transaction.
 */

export type PromotionDecision = "PROMOTE" | "REPEAT" | "LEFT";
export type EnrolmentOutcome = "PROMOTED" | "REPEATED" | "LEFT" | "COMPLETED";

export const MAX_GRADE = 13;

export type PromotionStep = {
  /** Status written on the OLD enrolment. */
  outcome: EnrolmentOutcome;
  /** Grade level of the NEW enrolment, or null when the student does not continue (left / finished Grade 13). */
  nextGrade: number | null;
};

/** Decide what happens to one student. Promoting out of Grade 13 completes schooling (no new enrolment). */
export function planStep(currentGrade: number, decision: PromotionDecision): PromotionStep {
  if (!Number.isInteger(currentGrade) || currentGrade < 1 || currentGrade > MAX_GRADE) {
    throw new RangeError(`Grade must be 1–${MAX_GRADE}`);
  }
  if (decision === "LEFT") return { outcome: "LEFT", nextGrade: null };
  if (decision === "REPEAT") return { outcome: "REPEATED", nextGrade: currentGrade };
  if (currentGrade === MAX_GRADE) return { outcome: "COMPLETED", nextGrade: null };
  return { outcome: "PROMOTED", nextGrade: currentGrade + 1 };
}

export function classLabel(gradeLevel: number, className: string): string {
  return `${gradeLevel}-${className}`;
}
