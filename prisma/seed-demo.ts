/**
 * DEMO DATA ONLY — fake, deterministic, multi-year data so search and reports can be tried and timed
 * (CLAUDE.md §8: no real student data in the repo; §12: performance with seeded multi-year data).
 *
 *   npm run db:seed-demo           add ~1,300 fake students (2018–2026), staff, classes, results
 *   npm run db:seed-demo -- --reset   remove everything this script created (admission/staff nos start DEMO-)
 *
 * Needs `npm run db:seed` first (academic years, grades). Refuses to run in production.
 */
import "dotenv/config";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../lib/generated/prisma/client";

if (process.env.NODE_ENV === "production") throw new Error("Demo data must never be loaded in production.");
const db = new PrismaClient({ adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL! }) });

const FIRST_YEAR = 2018;
const LAST_YEAR = 2026;
const PER_CLASS = 30;

// Small deterministic PRNG so two runs build identical data.
function rng(seed: number) {
  return () => {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const rand = rng(20260101);
const pick = <T,>(a: readonly T[]) => a[Math.floor(rand() * a.length)];
const int = (lo: number, hi: number) => lo + Math.floor(rand() * (hi - lo + 1));

const MALE = ["Mohamed", "Ahamed", "Abdul", "Riyas", "Fazil", "Nazeer", "Imran", "Safwan", "Hisham", "Rizwan", "Thaslim", "Aslam", "Farook", "Irfan", "Shafraz"];
const FEMALE = ["Fathima", "Aysha", "Nusrath", "Rizna", "Sumaiya", "Hafsa", "Zainab", "Nafla", "Shifa", "Rukshana", "Thahira", "Mariam", "Safna", "Fahma", "Ruzaina"];
const FAMILY = ["Lebbe", "Marikar", "Cassim", "Hameed", "Rahuman", "Nilam", "Jameel", "Sulaiman", "Careem", "Thaha", "Ismail", "Hassan", "Majeed", "Latiff"];

const SUBJECTS = [
  ["MATH", "Mathematics"], ["TAM", "Tamil"], ["ENG", "English"], ["SCI", "Science"], ["HIST", "History"],
  ["ISL", "Islam"], ["GEO", "Geography"], ["ICT", "ICT"], ["COM", "Commerce"], ["ART", "Art"],
] as const;
const OL_SUBJECTS = ["Tamil", "Mathematics", "English", "Science", "History", "Islam", "Geography", "Commerce", "ICT"];
const AL_BY_STREAM: Record<string, string[]> = {
  Arts: ["Tamil", "Geography", "History", "Islam"],
  Commerce: ["Accounting", "Business Studies", "Economics"],
  "Biological Science": ["Biology", "Chemistry", "Physics"],
  "Physical Science (Maths)": ["Combined Maths", "Chemistry", "Physics"],
};
const STREAMS = Object.keys(AL_BY_STREAM);

function nic(birthYear: number, female: boolean): string {
  const day = int(1, 365) + (female ? 500 : 0);
  return `${birthYear}${String(day).padStart(3, "0")}${String(int(0, 99999)).padStart(5, "0")}`; // 12-digit format
}
const olGrade = () => pick(["A", "A", "B", "B", "B", "C", "C", "C", "S", "W"]);
const alGrade = () => pick(["A", "A", "B", "B", "C", "C", "S", "F"]);

async function reset() {
  const ids = (await db.student.findMany({ where: { admissionNo: { startsWith: "DEMO-" } }, select: { id: true } })).map((s) => s.id);
  const inIds = { in: ids };
  await db.oLSubjectGrade.deleteMany({ where: { olResult: { studentId: inIds } } });
  await db.aLSubjectGrade.deleteMany({ where: { alResult: { studentId: inIds } } });
  for (const m of [db.oLResult, db.aLResult, db.scholarshipResult, db.guardian, db.activity, db.conductNote]) await (m as unknown as { deleteMany: (a: object) => Promise<unknown> }).deleteMany({ where: { studentId: inIds } });
  await db.examMark.deleteMany({ where: { enrolment: { studentId: inIds } } });
  await db.enrolment.deleteMany({ where: { studentId: inIds } });
  await db.student.deleteMany({ where: { id: inIds } });
  const staff = { in: (await db.staff.findMany({ where: { staffNo: { startsWith: "DEMO-" } }, select: { id: true } })).map((s) => s.id) };
  await db.reliefDuty.deleteMany({ where: { OR: [{ absentStaffId: staff }, { reliefStaffId: staff }] } });
  await db.timetableSlot.deleteMany({ where: { staffId: staff } });
  await db.teachingAssignment.deleteMany({ where: { staffId: staff } });
  await db.qualification.deleteMany({ where: { staffId: staff } });
  await db.class.updateMany({ where: { classTeacherId: staff }, data: { classTeacherId: null } });
  await db.class.deleteMany({ where: { enrolments: { none: {} }, academicYear: { year: { gte: FIRST_YEAR } } } });
  await db.staff.deleteMany({ where: { id: staff } });
  await db.scholarshipCutoff.deleteMany({ where: { district: "Demo District" } });
  console.log(`Removed demo data (${ids.length} students).`);
}

async function main() {
  if (process.argv.includes("--reset")) return reset();
  if (await db.student.findFirst({ where: { admissionNo: { startsWith: "DEMO-" } } })) {
    console.log("Demo data already loaded. Run with --reset first to rebuild it.");
    return;
  }
  const grades = new Map((await db.grade.findMany()).map((g) => [g.level, g.id]));
  if (grades.size < 13) throw new Error("Run `npm run db:seed` first.");
  const years = new Map<number, string>();
  for (let y = FIRST_YEAR; y <= LAST_YEAR; y++) years.set(y, (await db.academicYear.upsert({ where: { year: y }, create: { year: y }, update: {} })).id);
  const streams = new Map((await db.aLStream.findMany()).map((s) => [s.name, s.id]));

  // Subjects
  for (const [code, name] of SUBJECTS) await db.subject.upsert({ where: { code }, create: { code, name }, update: {} });
  const subjects = await db.subject.findMany({ where: { code: { in: SUBJECTS.map((s) => s[0]) } } });

  // Staff: 36 teachers + 4 non-teaching, each teacher with one subject qualification
  const staffIds: string[] = [];
  for (let i = 1; i <= 40; i++) {
    const female = rand() < 0.5;
    const by = int(1965, 1996);
    const teaching = i <= 36;
    const subj = subjects[(i - 1) % subjects.length];
    const given = pick(female ? FEMALE : MALE);
    const s = await db.staff.create({
      data: {
        staffNo: `DEMO-T${String(i).padStart(2, "0")}`,
        fullName: `${given} ${pick(MALE)} ${pick(FAMILY)}`,
        nameWithInitials: `${given[0]}. ${pick(MALE)[0]}. ${pick(FAMILY)}`,
        nic: nic(by, female), nicNormalized: nic(by, female),
        dob: new Date(Date.UTC(by, int(0, 11), int(1, 28))), gender: female ? "FEMALE" : "MALE",
        type: teaching ? "TEACHING" : "NON_TEACHING", serviceGrade: teaching ? pick(["SLTS 3-I", "SLTS 2-II", "SLTS 1"]) : "Minor staff",
        firstAppointmentDate: new Date(Date.UTC(by + 24, 0, 1)), joinedSchoolDate: new Date(Date.UTC(int(2005, 2022), 0, 1)),
        ...(teaching ? { qualifications: { create: [{ kind: "ACADEMIC", title: `B.A./B.Sc. in ${subj.name}`, institution: "University (demo)", year: by + 23 }, { kind: "PROFESSIONAL", title: "Post Graduate Diploma in Education", institution: "NIE (demo)", year: by + 26 }] } } : {}),
      },
    });
    staffIds.push(s.id);
  }
  const teachers = staffIds.slice(0, 36);

  // Classes per year
  const classIds = new Map<string, string>(); // `${year}|${grade}|${name}`
  let t = 0;
  for (let y = FIRST_YEAR; y <= LAST_YEAR; y++) {
    for (let g = 1; g <= 13; g++) {
      const names = g >= 12 ? STREAMS.slice(0, 3).map((s) => s.split(" ")[0]) : ["A", "B"];
      for (const name of names) {
        const c = await db.class.create({ data: { academicYearId: years.get(y)!, gradeId: grades.get(g)!, name, classTeacherId: teachers[t++ % teachers.length] } });
        classIds.set(`${y}|${g}|${name}`, c.id);
      }
    }
  }

  // Teaching assignments for the current year: each teacher takes their subject in a few classes
  const currentClasses = [...classIds.entries()].filter(([k]) => k.startsWith(`${LAST_YEAR}|`)).map(([, id]) => id);
  const ta: { staffId: string; academicYearId: string; classId: string; subjectId: string; periodsPerWeek: number }[] = [];
  teachers.forEach((staffId, i) => {
    const subjectId = subjects[i % subjects.length].id;
    for (let k = 0; k < 6; k++) ta.push({ staffId, academicYearId: years.get(LAST_YEAR)!, classId: currentClasses[(i * 3 + k * 5) % currentClasses.length], subjectId, periodsPerWeek: int(3, 5) });
  });
  await db.teachingAssignment.createMany({ data: ta, skipDuplicates: true });

  // Students: a cohort per (entry year, grade at entry). Each moves up a grade each year; ~2% leave.
  type Cohort = { admissionNo: string; fullName: string; initials: string; female: boolean; dob: Date; admissionDate: Date; track: { year: number; grade: number; cls: string }[]; left?: number; nic?: string };
  const cohort: Cohort[] = [];
  let seq = 0;
  const intake = (entryYear: number, entryGrade: number) => {
    for (const cls of ["A", "B"]) {
      for (let k = 0; k < PER_CLASS; k++) {
        const female = rand() < 0.5;
        const given = pick(female ? FEMALE : MALE);
        const mid = pick(MALE); const fam = pick(FAMILY);
        const birthYear = entryYear - entryGrade - 5;
        const left = rand() < 0.02 ? int(entryYear, LAST_YEAR) : undefined;
        const track: Cohort["track"] = [];
        for (let y = entryYear, g = entryGrade; y <= LAST_YEAR && g <= 13 && (left === undefined || y <= left); y++, g++) track.push({ year: y, grade: g, cls: g >= 12 ? STREAMS[k % 3].split(" ")[0] : cls });
        cohort.push({
          admissionNo: `DEMO-${entryYear}-${String(++seq).padStart(4, "0")}`,
          fullName: `${given} ${mid} ${fam}`, initials: `${given[0]}. ${mid[0]}. ${fam}`, female,
          dob: new Date(Date.UTC(birthYear, int(0, 11), int(1, 28))),
          admissionDate: new Date(Date.UTC(entryYear - (entryGrade - 1), 0, 6)),
          track, left, nic: entryYear - entryGrade + 13 <= 2026 && rand() < 0.15 ? nic(birthYear, female) : undefined,
        });
      }
    }
  };
  for (let g = 1; g <= 13; g++) intake(FIRST_YEAR, g);          // everyone already at school in the first year
  for (let y = FIRST_YEAR + 1; y <= LAST_YEAR; y++) intake(y, 1); // new Grade 1 intake each year
  const ready = cohort.filter((c) => c.track.length > 0);

  await db.student.createMany({
    data: ready.map((c) => ({
      admissionNo: c.admissionNo, fullName: c.fullName, nameWithInitials: c.initials,
      nic: c.nic ?? null, nicNormalized: c.nic ?? null, dob: c.dob, gender: c.female ? ("FEMALE" as const) : ("MALE" as const),
      admissionDate: c.admissionDate, religion: "Islam", address: "Galpanawa (demo)",
      leavingDate: c.left ? new Date(Date.UTC(c.left, 11, 15)) : null, leavingReason: c.left ? "Transferred (demo)" : null,
    })),
  });
  const idByAdm = new Map((await db.student.findMany({ where: { admissionNo: { startsWith: "DEMO-" } }, select: { id: true, admissionNo: true } })).map((s) => [s.admissionNo, s.id]));

  const enrolData: { studentId: string; academicYearId: string; classId: string; status: "ACTIVE" | "PROMOTED" | "LEFT" | "COMPLETED" }[] = [];
  for (const c of ready) {
    c.track.forEach((tr, i) => {
      const last = i === c.track.length - 1;
      const classId = classIds.get(`${tr.year}|${tr.grade}|${tr.cls}`) ?? [...classIds.entries()].find(([k]) => k.startsWith(`${tr.year}|${tr.grade}|`))![1];
      enrolData.push({
        studentId: idByAdm.get(c.admissionNo)!, academicYearId: years.get(tr.year)!, classId,
        status: !last ? "PROMOTED" : c.left ? "LEFT" : tr.grade === 13 && tr.year < LAST_YEAR ? "COMPLETED" : "ACTIVE",
      });
    });
  }
  await db.enrolment.createMany({ data: enrolData, skipDuplicates: true });
  await db.guardian.createMany({ data: ready.map((c) => ({ studentId: idByAdm.get(c.admissionNo)!, name: `${pick(MALE)} ${c.fullName.split(" ").at(-1)}`, relationship: "Father", phone: `07${int(1, 8)}${String(int(0, 9999999)).padStart(7, "0")}` })) });

  // National exams
  let idx = 10_000_000;
  const sch: { studentId: string; year: number; indexNo: string; totalMarks: number; district: string; medium: "TAMIL" }[] = [];
  const ol: { studentId: string; year: number; indexNo: string; grades: string[][] }[] = [];
  const al: { studentId: string; year: number; indexNo: string; stream: string }[] = [];
  for (const c of ready) {
    const studentId = idByAdm.get(c.admissionNo)!;
    for (const tr of c.track) {
      if (tr.grade === 5) sch.push({ studentId, year: tr.year, indexNo: String(++idx), totalMarks: int(80, 190), district: "Demo District", medium: "TAMIL" });
      if (tr.grade === 11 && !(c.left === tr.year)) ol.push({ studentId, year: tr.year, indexNo: String(3_000_000 + ++idx % 1_000_000), grades: OL_SUBJECTS.map((s) => [s, olGrade()]) });
      if (tr.grade === 13 && !(c.left === tr.year)) al.push({ studentId, year: tr.year, indexNo: String(7_000_000 + ++idx % 1_000_000), stream: STREAMS[(idx + tr.year) % STREAMS.length] });
    }
  }
  await db.scholarshipResult.createMany({ data: sch, skipDuplicates: true });
  for (let y = FIRST_YEAR; y <= LAST_YEAR; y++) await db.scholarshipCutoff.upsert({ where: { year_district_medium: { year: y, district: "Demo District", medium: "TAMIL" } }, create: { year: y, district: "Demo District", medium: "TAMIL", cutoff: int(130, 150) }, update: {} });
  for (const r of ol) await db.oLResult.create({ data: { studentId: r.studentId, year: r.year, indexNo: r.indexNo, grades: { create: r.grades.map(([subject, grade]) => ({ subject, grade })) } } });
  for (const r of al) {
    await db.aLResult.create({
      data: {
        studentId: r.studentId, year: r.year, indexNo: r.indexNo, streamId: streams.get(r.stream)!,
        zScore: (rand() * 3 - 1.2).toFixed(4), districtRank: int(1, 4000), islandRank: int(1, 120000), universityEligible: rand() < 0.4,
        grades: { create: AL_BY_STREAM[r.stream].map((subject) => ({ subject, grade: alGrade() })) },
      },
    });
  }


  // Term exam marks: 2025 terms 1–3 and 2026 terms 1–2 (term 3 left empty so entry can be tried).
  const demoSubjects = await db.subject.findMany({ where: { code: { in: SUBJECTS.map((s) => s[0]) } } });
  const termIds = new Map<string, string>();
  for (const [y, n] of [[2025, 1], [2025, 2], [2025, 3], [2026, 1], [2026, 2]] as const) {
    const t = await db.term.upsert({ where: { academicYearId_number: { academicYearId: years.get(y)!, number: n } }, create: { academicYearId: years.get(y)!, number: n }, update: {} });
    termIds.set(`${y}|${n}`, t.id);
  }
  const markEnrolments = await db.enrolment.findMany({ where: { student: { admissionNo: { startsWith: "DEMO-" } }, academicYearId: { in: [years.get(2025)!, years.get(2026)!] } }, select: { id: true, academicYearId: true } });
  const ability = new Map<string, number>();
  const marksRows: { termId: string; enrolmentId: string; subjectId: string; mark: number | null; isAbsent: boolean }[] = [];
  for (const e of markEnrolments) {
    const year = e.academicYearId === years.get(2025) ? 2025 : 2026;
    const studentBase = ability.get(e.id.slice(0, 8)) ?? (ability.set(e.id.slice(0, 8), 35 + rand() * 50), ability.get(e.id.slice(0, 8))!);
    for (const n of year === 2025 ? [1, 2, 3] : [1, 2]) {
      for (const s of demoSubjects) {
        const absent = rand() < 0.01;
        const m = Math.max(0, Math.min(100, Math.round(studentBase + (rand() - 0.5) * 36 + n * 2)));
        marksRows.push({ termId: termIds.get(`${year}|${n}`)!, enrolmentId: e.id, subjectId: s.id, mark: absent ? null : m, isAbsent: absent });
      }
    }
  }
  for (let i = 0; i < marksRows.length; i += 5000) await db.examMark.createMany({ data: marksRows.slice(i, i + 5000), skipDuplicates: true });

  console.log(`Demo data loaded: ${ready.length} students, ${enrolData.length} enrolments, ${staffIds.length} staff, ${classIds.size} classes, ${sch.length} scholarship, ${ol.length} O/L, ${al.length} A/L results, ${marksRows.length} exam marks.`);
}

main().catch((e) => { console.error(e); process.exitCode = 1; }).finally(() => db.$disconnect());
