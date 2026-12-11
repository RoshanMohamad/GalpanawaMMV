/**
 * DEMO DATA ONLY — builds a clash-free timetable from the demo teaching assignments so the timetable
 * screens have something to show.
 *
 *   npm run db:seed-demo-timetable             place the demo assignments (current year)
 *   npm run db:seed-demo-timetable -- --reset  remove the placed demo periods
 *
 * Needs `npm run db:seed-demo` first. Refuses to run in production. Greedy placement: each lesson goes
 * to the first period where neither the class nor the teacher is busy; anything that does not fit
 * stays unplaced, which the Assignments page shows as "still to place".
 */
import "dotenv/config";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../lib/generated/prisma/client";

if (process.env.NODE_ENV === "production") throw new Error("Demo data must never be loaded in production.");
const db = new PrismaClient({ adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL! }) });
const DAYS = 5;
const PERIODS = 8;

async function main() {
  const demo = { in: (await db.staff.findMany({ where: { staffNo: { startsWith: "DEMO-" } }, select: { id: true } })).map((s) => s.id) };
  if (process.argv.includes("--reset")) {
    const r = await db.timetableSlot.deleteMany({ where: { staffId: demo } });
    console.log(`Removed ${r.count} demo timetable periods.`);
    return;
  }
  const assignments = await db.teachingAssignment.findMany({ where: { staffId: demo, academicYear: { isCurrent: true } }, orderBy: [{ classId: "asc" }, { subjectId: "asc" }] });
  if (assignments.length === 0) return console.log("No demo assignments found. Run db:seed-demo first.");
  await db.timetableSlot.deleteMany({ where: { staffId: demo } });

  const classBusy = new Set<string>();
  const teacherBusy = new Set<string>();
  const data: { academicYearId: string; classId: string; day: number; period: number; subjectId: string; staffId: string }[] = [];
  let wanted = 0;
  // Spread lessons: walk the grid period-major so a subject lands on different days.
  const cursor = new Map<string, number>();
  for (const a of assignments) {
    for (let n = 0; n < a.periodsPerWeek; n++) {
      wanted++;
      const start = cursor.get(a.classId) ?? 0;
      for (let i = 0; i < DAYS * PERIODS; i++) {
        const cell = (start + i) % (DAYS * PERIODS);
        const period = Math.floor(cell / DAYS) + 1;
        const day = (cell % DAYS) + 1;
        const ck = `${a.classId}|${day}|${period}`;
        const tk = `${a.staffId}|${day}|${period}`;
        if (classBusy.has(ck) || teacherBusy.has(tk)) continue;
        classBusy.add(ck);
        teacherBusy.add(tk);
        data.push({ academicYearId: a.academicYearId, classId: a.classId, day, period, subjectId: a.subjectId, staffId: a.staffId });
        cursor.set(a.classId, cell + 1);
        break;
      }
    }
  }
  await db.timetableSlot.createMany({ data });
  console.log(`Placed ${data.length} of ${wanted} demo periods.`);
}

main().catch((e) => { console.error(e); process.exitCode = 1; }).finally(() => db.$disconnect());
