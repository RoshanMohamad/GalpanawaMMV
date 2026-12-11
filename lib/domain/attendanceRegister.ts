/** One cell of a printed monthly register: P present, L late, A absent, "" for a day nobody submitted. */
export type RegisterCell = "P" | "L" | "A" | "";

export function registerCell(day: string, markedDays: ReadonlySet<string>, exceptions: ReadonlyMap<string, "ABSENT" | "LATE">): RegisterCell {
  if (!markedDays.has(day)) return "";
  const e = exceptions.get(day);
  return e === "ABSENT" ? "A" : e === "LATE" ? "L" : "P";
}

/** Day-of-month label for a column: "2026-03-09" becomes "9". */
export function dayLabel(iso: string): string {
  return String(Number(iso.slice(8, 10)));
}
