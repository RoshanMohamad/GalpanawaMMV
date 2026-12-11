/** Co-curricular and conduct record (R-30). Pure helpers. */

export const ACTIVITY_KINDS = ["SPORT", "CLUB", "PREFECT", "AWARD", "OTHER"] as const;
export type ActivityKindValue = (typeof ACTIVITY_KINDS)[number];

export const ACTIVITY_LABEL: Record<ActivityKindValue, string> = { SPORT: "Sport", CLUB: "Club / society", PREFECT: "Prefect / leader", AWARD: "Award", OTHER: "Other" };

export const ACTIVITY_LEVELS = ["School", "Zonal", "District", "Provincial", "National", "International"] as const;

/** "Football (Provincial, 2nd place)" for certificates and lists. */
export function activityLine(a: { title: string; level: string | null; position: string | null }): string {
  const bits = [a.level, a.position].filter(Boolean).join(", ");
  return bits ? `${a.title} (${bits})` : a.title;
}

export function countByKind<T extends { kind: ActivityKindValue }>(rows: readonly T[]): Record<ActivityKindValue, number> {
  const out = Object.fromEntries(ACTIVITY_KINDS.map((k) => [k, 0])) as Record<ActivityKindValue, number>;
  for (const r of rows) out[r.kind]++;
  return out;
}
