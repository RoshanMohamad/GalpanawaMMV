import "server-only";
import { db } from "@/lib/db";

/** Typed app settings with defaults. Values marked ⚠ in CLAUDE.md §4 must be confirmed by the Principal. */
export const SETTING_DEFAULTS = {
  "attendance.lateCountsAsPresent": true, // ⚠ open question 14
  "exams.flagAbsentOnRankLists": true, // ⚠ open question 4
} satisfies Record<string, boolean>;

export type SettingKey = keyof typeof SETTING_DEFAULTS;

export async function getSetting<K extends SettingKey>(key: K): Promise<(typeof SETTING_DEFAULTS)[K]> {
  const row = await db.appSetting.findUnique({ where: { key } });
  return (row?.value ?? SETTING_DEFAULTS[key]) as (typeof SETTING_DEFAULTS)[K];
}
