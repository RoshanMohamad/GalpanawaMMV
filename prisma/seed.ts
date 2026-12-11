/**
 * Seed: reference data + starter accounts. Safe to run more than once (upserts; never resets passwords).
 * No real student data — ever (CLAUDE.md §8). Run with: npx prisma db seed
 */
import "dotenv/config";
import { randomBytes } from "node:crypto";
import bcrypt from "bcryptjs";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../lib/generated/prisma/client";

const db = new PrismaClient({ adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL! }) });

const CURRENT_YEAR = 2026;

function tempPassword(): string {
  const alphabet = "abcdefghjkmnpqrstuvwxyz23456789";
  for (;;) {
    const chars = Array.from(randomBytes(12), (b) => alphabet[b % alphabet.length]);
    const pw = `${chars.slice(0, 4).join("")}-${chars.slice(4, 8).join("")}-${chars.slice(8).join("")}`;
    if (/\d/.test(pw) && /[a-z]/.test(pw)) return pw;
  }
}

async function main() {
  // Academic years 2010 → current, and the current year's three terms (dates set later by the school).
  for (let year = 2010; year <= CURRENT_YEAR; year++) {
    await db.academicYear.upsert({ where: { year }, create: { year, isCurrent: year === CURRENT_YEAR }, update: {} });
  }
  await db.academicYear.updateMany({ where: { year: { not: CURRENT_YEAR } }, data: { isCurrent: false } });
  const current = await db.academicYear.findUniqueOrThrow({ where: { year: CURRENT_YEAR } });
  await db.academicYear.update({ where: { id: current.id }, data: { isCurrent: true } });
  for (const number of [1, 2, 3]) {
    await db.term.upsert({
      where: { academicYearId_number: { academicYearId: current.id, number } },
      create: { academicYearId: current.id, number },
      update: {},
    });
  }

  for (let level = 1; level <= 13; level++) {
    await db.grade.upsert({ where: { level }, create: { level }, update: {} });
  }

  // ⚠ Defaults from CLAUDE.md §4 — the Principal confirms or changes them in Settings.
  for (const [grade, minMark] of [["A", 75], ["B", 65], ["C", 50], ["S", 35], ["W", 0]] as const) {
    await db.gradeScale.upsert({
      where: { effectiveFromYear_grade: { effectiveFromYear: 2010, grade } },
      create: { effectiveFromYear: 2010, grade, minMark },
      update: {},
    });
  }

  for (const [i, name] of ["Casual", "Medical", "Duty", "Short leave", "Maternity"].entries()) {
    await db.leaveType.upsert({ where: { name }, create: { name, sortOrder: i }, update: {} });
  }

  for (const [i, name] of [
    "Arts",
    "Commerce",
    "Biological Science",
    "Physical Science (Maths)",
    "Engineering Technology",
    "Biosystems Technology",
  ].entries()) {
    await db.aLStream.upsert({ where: { name }, create: { name, sortOrder: i }, update: {} });
  }

  await db.periodConfig.upsert({
    where: { effectiveFromYear_gradeFrom: { effectiveFromYear: 2010, gradeFrom: 1 } },
    create: { effectiveFromYear: 2010, gradeFrom: 1, gradeTo: 13, daysPerWeek: 5, periodsPerDay: 8 },
    update: {},
  });

  await db.oLQualificationRule.upsert({
    where: { effectiveFromYear: 2010 },
    create: {
      effectiveFromYear: 2010,
      minPasses: 6,
      minCredits: 3,
      requireFirstLanguage: true,
      requireMathematics: true,
      notes: "Default from the project plan — confirm with the Principal.",
    },
    update: {},
  });

  // Starter accounts. Existing accounts are left untouched (passwords are never reset by the seed).
  const starters = [
    { username: "principal", displayName: "The Principal", role: "PRINCIPAL" as const },
    { username: "clerk.demo", displayName: "Demo Admin Clerk", role: "ADMIN_CLERK" as const },
    { username: "teacher.demo", displayName: "Demo Class Teacher", role: "CLASS_TEACHER" as const },
  ];
  const created: { username: string; password: string }[] = [];
  for (const s of starters) {
    if (await db.user.findUnique({ where: { username: s.username } })) continue;
    const password = process.env.SEED_INITIAL_PASSWORD || tempPassword();
    await db.user.create({ data: { ...s, passwordHash: await bcrypt.hash(password, 12), mustChangePassword: true } });
    created.push({ username: s.username, password });
  }

  console.log("Seed complete: years 2010–%d, grades 1–13, grade scale, leave types, streams, periods, O/L rule.", CURRENT_YEAR);
  if (created.length) {
    console.log("\nNew accounts (temporary passwords — each must be changed at first sign-in):");
    for (const c of created) console.log(`  ${c.username.padEnd(14)} ${c.password}`);
    console.log("\nDelete or deactivate the demo accounts before real data is entered.");
  } else {
    console.log("Accounts already exist — passwords unchanged.");
  }
}

main()
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(() => db.$disconnect());
