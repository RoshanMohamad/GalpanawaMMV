# CLAUDE.md — Galpanawa MMV School Management System

Planning and working guide for Claude Code on this repo. Read this before every task.
It is also the checklist for gap audits: every requirement in the Principal's proposal
appears in **§6 Module checklist** with an ID (`R-xx`). When asked "what's missing?",
audit the code against that list.

---

## 1. Project at a glance

| | |
|---|---|
| **Client** | The Principal, NK/Galpanawa Muslim Maha Vidyalaya, Galpanawa (Sri Lanka) |
| **Motto** | "Respect Others" |
| **Source spec** | *Software Requirements Specification & Project Proposal — Comprehensive School Management Database System (2010–2040)*, 3 pages, keep a copy at `docs/proposal.pdf` |
| **Developer** | Roshan |
| **Goal** | One secure web system holding every student and staff record from **2010 to 2040**, with timetables, attendance, term-exam analytics, national-exam archives, instant search, and one-click PDF/Excel printouts |
| **Users** | Principal, Admin Clerk, Class Teacher (role-based) |
| **Grades** | 1 to 13, classes such as `11-A` |
| **School year** | Calendar year (Jan–Dec), 3 terms |

**Core principle from the proposal:** any student or teacher record from 2010–2040 can be
found, analysed and printed within seconds.

---

## 2. Tech stack

| Layer | Choice | Notes |
|---|---|---|
| Framework | **Next.js (App Router) + React + TypeScript** | Server Components for reports; Server Actions for forms |
| Database | **PostgreSQL** | 30 years of data, relational and report-heavy, so SQL is the right fit |
| ORM | **Prisma** | Use raw SQL (`$queryRaw`) for heavy analytics and rank queries |
| Auth | Auth.js (credentials) or Lucia | Username + password, bcrypt/argon2, sessions in DB |
| UI | Tailwind CSS + shadcn/ui | Tables via TanStack Table |
| Validation | Zod | One schema shared by forms and server actions |
| PDF | `@react-pdf/renderer` (or Playwright print-to-PDF for complex timetables) | A4, school header with logo |
| Excel | `exceljs` | Both export **and** import templates (historical data migration) |
| Search | Postgres `pg_trgm` + indexes | Partial-name live search without a separate search service |
| Hosting | **Free services only** — see §2a | No paid service anywhere in the stack |
| Backups | Nightly encrypted `pg_dump` to two free off-site locations | See §8 |

Keep dependencies lean; the dev machine has 8 GB RAM.

---

## 2a. Hosting: free services only

**Decision:** the system runs entirely on free tiers. Every free tier has a catch, so the
design assumes **any one host can disappear** and recovery is always possible from backups.

| Role | Service (free) | Why | Catch to design around |
|---|---|---|---|
| App + database | Vercel Hobby, set to the Singapore region (sin1)
| Domain, SSL, protection | **Cloudflare free** (DNS + proxy) with **Cloudflare Tunnel** (`cloudflared`) | No open inbound ports on the VM, free TLS, basic DDoS protection | Needs a domain. Ask the school whether it has one (§10). |
| Code + CI | **GitHub** private repo + GitHub Actions | Lint, typecheck, tests on every push | **Never** put real student data, dumps or `.env` in the repo |
| Off-site backup 1 | **Cloudflare R2** free tier (S3-compatible) | Nightly encrypted dumps | Keep total size inside the free allowance; prune old dailies |
| Off-site backup 2 | School-owned **Google Drive** (weekly encrypted dump via `rclone`) | The school keeps a copy it controls even if the developer leaves | Drive account must belong to the school, not the developer |
| Uptime alert | **UptimeRobot** free (or Better Stack free) | Email/WhatsApp-style alert to developer when the site is down | — |
| Transactional email (optional) | Brevo or Resend free tier | Password-reset emails | Daily send caps; not needed for v1 (admin resets passwords) |

**Fallback stack (if the Oracle VM is lost and can't be recreated):** restore the latest dump
into **Neon Free** (1 GB per project; compute scales to zero when idle) and deploy the app to
any free Node host. Keep `DATABASE_URL` the only coupling, so switching is a config change.
Note: **Vercel Hobby is for non-commercial use only.** If Roshan is paid for this project,
Vercel Hobby is not allowed. Avoid **Supabase Free** as the primary DB because projects pause
after a week of low activity, which school holidays will trigger.

### Storage budget (keep it free for 30 years)
Assume ~1,000 students (confirm, §10). Attendance is the only table that grows fast:
- **Store attendance exceptions only.** Write a row only for `ABSENT` or `LATE`; a missing row on a school day means present. Keep a `SchoolDay(date, isSchoolDay)` calendar and a `AttendanceSubmission(classId, date, submittedBy)` row so "marked, all present" is different from "not marked yet". This cuts attendance rows by roughly 90%.
- Store photos and generated PDFs **outside** Postgres (R2 bucket or VM disk), with only the key in the DB. Regenerate PDFs on demand instead of storing them, except issued certificates.
- Target: whole database stays **under 1 GB** for decades, so the Neon fallback always fits.
- Add an admin "System health" card showing DB size, last backup time and last restore test.

### Deployment
- `docker compose -f compose.prod.yml up -d` on the VM; images built for **linux/arm64**.
- Next.js `output: "standalone"`; Postgres data on a named volume on the block volume.
- Run `prisma migrate deploy` on release. Never run `migrate dev` in production.
- Postgres is not exposed to the internet; only `cloudflared` → Caddy → app.
- Timezone `Asia/Colombo` for app and cron jobs.

---

## 3. Brand and UI

Logo: `public/brand/logo.png` (crest with crescent, twin minarets, open book, "RESPECT OTHERS").

| Token | Hex | Use |
|---|---|---|
| `--brand-navy` | `#2E3192` | Headings, primary buttons, report headers |
| `--brand-green` | `#006738` | Accents, success states, active nav |
| `--brand-sky` | `#BEE7FA` | Soft backgrounds, table header tint |
| Neutral | Tailwind `slate` | Body text, borders |

- Clean admin UI: users are school office staff and teachers, often on modest laptops or phones. Prioritise speed, big click targets and clear tables over decoration.
- Every printed report has the same header: logo, school name, "Galpanawa", report title, year/term, generated date. Footer has page X of Y and a signature line where relevant (Principal / Class Teacher).
- Mobile-friendly for attendance marking (class teachers mark on phones).
- The Arabic phrase on the crest is part of the logo image; never retype or re-render it.
- **Design source:** Figma file https://www.figma.com/design/nx6tJc3GPKLbgc6bMqoUx2 (page "Screens"). Frames are numbered 01–34 (desktop 1440 px, mobile 06/06b/06c at 390 px, A4 prints 32–34) and cover R-01 to R-39. Reuse its components (Sidebar, Topbar, NavItem, Button, GradeBadge, StatCard, AttendanceRow, ReportCard) and colour variables. Sample data in the designs is fake.

---

## 4. Sri Lankan education rules (domain knowledge)

Encode these as **configurable settings**, not hard-coded constants. Values marked ⚠ must be
confirmed with the Principal (see §10).

### NIC numbers
- NICs are issued at **age 16+**, so most students have **no NIC**. `student.nic` is optional; admission number is the primary identifier.
- Accept both formats: old `^\d{9}[VvXx]$`, new `^\d{12}$`. Normalise to uppercase; store as entered plus a normalised column for search.

### Term-exam grade bands (school exams) ⚠
Default: **A ≥ 75, B ≥ 65, C ≥ 50, S ≥ 35, W < 35** (out of 100). Store in `grade_scale` table, versioned by year, so historical results keep the scale used at the time.

### Ranking
- Rank by total marks, **standard competition ranking** (ties share a rank: 1, 2, 2, 4).
- ⚠ Absent subjects (`AB`) vs zero: store `AB` separately from `0`. Default: average = total ÷ subjects actually sat; flag students with any `AB`.
- Class subject average = mean of non-absent marks for that subject in that class and term.

### Grade 5 Scholarship
- Total marks out of 200.
- **Cut-off mark varies by year, district and medium**, so store `(year, district, medium, cutoff)` in its own table; pass/fail is computed against it.

### G.C.E. O/L
- Subject grades **A, B, C, S, W**.
- ⚠ A/L qualification rule changes over time. Default (configurable per year): 6 passes including first language and Mathematics, with at least 3 credit passes (C or better). Store the rule per year.

### G.C.E. A/L
- A/L uses **A, B, C, S, F** (F, not W).
- Streams (proposal says Arts, Commerce, Science, Maths, Technology). Use a lookup table seeded with: Arts, Commerce, Biological Science, Physical Science (Maths), Engineering Technology, Biosystems Technology.
- **Z-score, district rank and island rank are imported from official results, never calculated.**
- University eligibility: store as an imported/entered flag plus notes.

### Timetable defaults ⚠
- 5 days × 8 periods = 40 periods/week per class (configurable per grade; primary may differ).
- Teacher load example from the proposal: 28 periods/week; free/relief = total slots − assigned.

### Leave types
Casual, Medical, Duty (seed these; allow more such as Maternity, Short leave).

---

## 5. Data model (Prisma outline)

Design rules:
- **Year-scoped enrolment.** A student's class is never stored on the student row; it lives in `Enrolment(studentId, academicYear, classId)`. This is what makes "all students in 11-A in 2018" work.
- Soft-delete only (`deletedAt`). Nothing from the 30-year archive is ever hard-deleted.
- `createdBy`, `updatedBy`, timestamps on every table, plus an `AuditLog` for edits to marks, results and personal data.

Core entities:

```
AcademicYear(id, year, isCurrent)
Term(id, academicYearId, number 1..3, startDate, endDate)
Grade(id, level 1..13)            Class(id, gradeId, academicYearId, name "A", classTeacherId, medium)
Subject(id, code, name, gradeRange, isOptional, basket?)

Student(id, admissionNo UNIQUE, fullName, nameWithInitials, nic?, dob, gender, religion?,
        admissionDate, leavingDate?, leavingReason?, address, photoUrl?)
Guardian(id, studentId, name, relationship, phone, nic?, occupation?)
Enrolment(id, studentId, academicYearId, classId, promotedFrom?, status)   // annual promotions
StudentSubject(id, enrolmentId, subjectId)                                  // optional / basket subjects

Staff(id, staffNo, fullName, nic, dob, gender, type TEACHING|NON_TEACHING, serviceGrade,
      firstAppointmentDate, joinedSchoolDate, exitDate?, exitType? TRANSFER|RETIREMENT|RESIGNATION)
Qualification(id, staffId, kind ACADEMIC|PROFESSIONAL, title, institution, year)
StaffPromotion(id, staffId, fromGrade, toGrade, effectiveDate)

TeachingAssignment(id, staffId, academicYearId, classId, subjectId, periodsPerWeek)
TimetableSlot(id, academicYearId, classId, day 1..5, period 1..8, subjectId, staffId, room?)
  UNIQUE(academicYearId, classId, day, period)
  UNIQUE(academicYearId, staffId, day, period)   // clash detection enforced by DB
ReliefDuty(id, date, period, absentStaffId, reliefStaffId, classId)

SchoolDay(date PK, isSchoolDay, note?)                                   // holidays, poya days, closures
AttendanceSubmission(id, classId, date, submittedBy, submittedAt)        UNIQUE(classId, date)
StudentAttendance(id, date, enrolmentId, status ABSENT|LATE)             UNIQUE(date, enrolmentId)
  // exceptions only: no row on a submitted school day = present (see §2a storage budget)
StaffAttendance(id, date, staffId, arrivalTime?, departureTime?, status)
Leave(id, staffId, type, fromDate, toDate, halfDay?, reason, approvedBy?)

ExamMark(id, termId, enrolmentId, subjectId, mark? , isAbsent)          UNIQUE(termId, enrolmentId, subjectId)
GradeScale(id, effectiveFromYear, grade, minMark)

ScholarshipResult(id, studentId, year, indexNo, totalMarks, district, medium)
ScholarshipCutoff(year, district, medium, cutoff)
OLResult(id, studentId, year, indexNo, attempt) + OLSubjectGrade(olResultId, subject, grade)
ALResult(id, studentId, year, indexNo, stream, zScore?, districtRank?, islandRank?, universityEligible?)
  + ALSubjectGrade(alResultId, subject, grade)

Activity(id, studentId, year, kind SPORT|CLUB|PREFECT|AWARD|OTHER, title, level?, position?)
ConductNote(id, studentId, date, kind POSITIVE|DISCIPLINE, note, recordedBy)
Certificate(id, studentId, kind LEAVING|CHARACTER, serialNo, issuedDate, issuedBy, pdfUrl?)

User(id, username, passwordHash, role PRINCIPAL|ADMIN_CLERK|CLASS_TEACHER, staffId?, isActive)
AuditLog(id, userId, action, entity, entityId, before JSONB, after JSONB, at)
```

Analytics (rank, averages, grade distribution, attendance %) are **computed in SQL views or
queries, not stored**, so they can never go stale. Add materialised views only if a report is
measurably slow.

Indexes: `pg_trgm` GIN on `student.fullName`, `staff.fullName`; btree on `admissionNo`, `nic`,
all national-exam `indexNo` columns, and `(academicYearId, classId)` on enrolments.

---

## 6. Module checklist (requirements traceability)

Status: `[ ]` not started · `[~]` in progress · `[x]` done. Update this as work lands.

### Registry (proposal §2)
- [x] **R-01** Student master registry: admission no, full name, NIC, DOB, gender, admission date, guardian contacts — verified live 11/12/2026 (sign-in, create/edit, validation errors, audit entries, own-class scoping)
- [x] **R-02** Annual class promotions (bulk promote a class to next grade at year end, with exceptions) — verified live 11/12/2026: promote / repeat / left per student, history kept, already-promoted class cannot be re-run
- [x] **R-03** Date of leaving and leaving-certificate issuance — leaving date and reason verified live; the leaving certificate is R-31 (done)
- [x] **R-04** Staff registry: name, NIC, service grade, first appointment, joined school, qualifications, assigned subjects — verified live 11/12/2026; assigned subjects fill in once R-06 creates teaching assignments
- [x] **R-05** Staff promotions history and transfer / retirement / resignation exit — verified live 11/12/2026: promotions update service grade; exit deactivates sign-in

### Timetable and workload (proposal §3)
- [x] **R-06** Assign subjects + grades to each teacher; auto total weekly periods and free/relief periods — assignments per teacher/class/subject with weekly load, still-to-place and free periods; verified live 11/12/2026
- [x] **R-07** Individual teacher timetable (view + print) — teacher week view with load; PDF print
- [x] **R-08** Class timetables Grade 1–13 (view + print) — editable grid (Principal, Clerk), read-only for teachers; PDF print
- [x] **R-09** School-wide master timetable (view + print) — all classes on one screen; A4 landscape PDF
- [x] **R-10** Automatic clash detection (teacher and classroom never double-booked) — teacher and room clashes refused in the editor and by database unique rules; weekly quota enforced; verified live 11/12/2026
- [x] **R-11** Daily relief: list free teachers for each period when someone is on leave; record relief duty — absent teachers from approved leave or staff attendance, free teachers per period, relief recorded and audited; verified live 11/12/2026

### Attendance (proposal §4)
- [x] **R-12** Fast class-wise student attendance (Present / Absent / Late), default all-present, tap to change — mobile-first register, only exceptions stored, holiday/weekend/future refusal, teacher 7-day window, re-submission audited; verified live 11/12/2026
- [x] **R-13** Monthly, termly, annual attendance % per student and per class — per-class report with Excel + PDF; unmarked days never count as present; verified live 11/12/2026
- [x] **R-14** Staff arrival/departure log — daily entry pre-filled from approved leave, monthly summary; verified live 11/12/2026
- [x] **R-15** Leave log (Casual, Medical, Duty) + monthly summary for the Principal — request/approve/reject/withdraw, overlap and no-school-day checks, Principal entries auto-approved; verified live 11/12/2026

### Term exams (proposal §5)
- [x] **R-16** Marks entry per class × subject × term (spreadsheet-style grid, keyboard navigable, autosave) — grid with arrow/Enter navigation and autosave; AB stored separately from 0; verified live 11/12/2026
- [x] **R-17** Total marks and class rank (1st, 2nd, 3rd + full order) — total, class rank with ties (1, 2, 2, 4), top three; verified live
- [x] **R-18** Student average and class subject average — student average (over subjects sat) and class subject average (non-absent); verified live
- [x] **R-19** Auto grade A/B/C/S/W + per-subject count and % of each grade — grade per mark from the year's grade bands, count and % per grade per subject, pass rate; verified live
- [x] **R-20** Term 1 → 2 → 3 progress report; top achievers and students needing remedial support — three-term progress with rank/average change, top achievers, students graded W, per-student report card PDF; verified live

### National exams (proposal §6)
- [x] **R-21** Grade 5 Scholarship: index no, marks, district cut-off comparison, pass/fail, class pass % — marks vs the year/district/medium cut-off, pass/fail, pass % by class; verified live 11/12/2026
- [x] **R-22** O/L: index no, subject grades, A/L qualification status, subject-wise school pass rate — A/L qualification from the per-year rule with reasons, subject-wise pass rates; verified live 11/12/2026
- [x] **R-23** A/L: index no, stream, subject grades, Z-score, district/island rank, university eligibility — z-score, ranks and eligibility are imported, never calculated; verified live 11/12/2026
- [x] **R-24** Year-over-year national exam trend reports (2010–2040) — yearly pass-rate table plus one-subject-over-the-years view, Excel export; verified live 11/12/2026

### Search (proposal §7)
- [x] **R-25** Search by admission no or national exam index no — admission no and national-exam index no (Scholarship, O/L, A/L) verified live 11/12/2026
- [x] **R-26** Search by NIC (students and staff) — student and staff NIC, old and new format, verified live 11/12/2026
- [x] **R-27** Partial/full name live search with suggestions — partial/full name and initials search with live suggestions in the top bar; verified live, ~0.2 s in production mode on 1,260 demo students
- [x] **R-28** Filter by year + class (e.g. 11-A in 2018) — year + class filter verified live (e.g. 11-A in 2020); Class Teachers limited to own classes
- [x] **R-29** Search by subject: teachers qualified/assigned; students with 'A' in a subject — teachers by qualification/assignment, students with an A (O/L, A/L, and term marks once Phase 3 adds them); verified live

### Other modules and security (proposal §8)
- [x] **R-30** Co-curricular, sports, prefects, awards, conduct remarks — activities by year and type, conduct remarks, student page summary; Class Teachers limited to own class; verified live 11/12/2026 (the student page card could not be opened on this low-memory machine, so it is checked by typecheck only)
- [x] **R-31** Auto-generated Leaving and Character certificates (serial numbered) — Clerk drafts, Principal signs, serial numbers never reused, A4 PDF with a DRAFT banner until signed; wording is a placeholder until the school gives a sample (question 8); verified live 11/12/2026
- [x] **R-32** Role-based access: Principal, Admin Clerk, Class Teacher — sign-in, role-filtered nav, restricted pages and own-class scoping verified live 11/12/2026; lockout after 5 wrong passwords (even the right password refused while locked), Principal unlock, forced password change on first sign-in (other pages and downloads blocked until changed) verified live 13/12/2026. Accounts are linked to their staff record on Users & roles (required for a Class Teacher, who sees only classes where that staff member is class teacher; linked, already-linked, exited and unlink cases checked on the server) — added and verified live 13/12/2026
- [~] **R-33** Automated daily backups, local + cloud — `scripts/backup.sh` (pg_dump, age encryption, retention, R2 and Drive copies, status recorded for System health) and `scripts/restore-test.sh` written, syntax-checked, and the status recording and local pruning tested; not yet run end to end because age, rclone and a VM are not available on the dev machine. Setup and rebuild steps in `docs/backup.md`
- [x] **R-34** One-click PDF and Excel export: mark sheets, teacher timetables, rank lists, attendance registers, certificates — monthly attendance register (Excel + PDF A4 landscape, `layout=register`), rank lists (the class mark sheet is ordered by rank), class mark sheet (PDF A4 landscape + Excel), student report card (PDF), class attendance report (PDF + Excel), class/teacher/master timetables (PDF + Excel, one data loader in `lib/timetable/print.ts`), leaving and character certificates (PDF). Timetable PDF/Excel and attendance-register PDF/Excel routes verified live 13/12/2026 (status, file type, file name; master PDF checked as A4 landscape); Class Teachers get timetables but not import templates

### Added by developer (not in proposal, needed to deliver it)
- [x] **R-35** Historical data import (2010–present) from Excel templates, with validation report — students and national exam results (Scholarship, O/L, A/L) verified live 11/12/2026; staff (`/staff/import`, qualifications column, existing staff no / NIC skipped) and term marks (`/exams/import`, class-prefilled template, subject columns by code or name, unknown columns refused, locked terms refused, changed marks audited one by one) verified live 13/12/2026 with check-only and real runs
- [x] **R-36** Audit log for marks, results and personal-data edits — settings, users, registry actions, term lock/unlock and edits to existing marks are logged (verified live); national-exam results (import, manual entry, delete) are logged too, verified live; code audit 13/12/2026: every server action that changes data writes an audit entry in the same transaction (route handlers only read)
- [x] **R-37** Settings screen: grade bands, periods/day, leave types, streams, O/L qualification rule, scholarship cut-offs — every settings form saved live 13/12/2026 (grade bands, rules, calendar term dates and holidays, periods, subjects, leave types, streams, O/L rule, cut-offs), each with its validation error checked and each change in the audit log
- [x] **R-38** Principal dashboard: today's attendance, staff on leave, upcoming tasks, latest exam summaries — dashboard per role (Principal, Clerk, Class Teacher own class) with today's attendance %, staff on leave, tasks (unmarked registers, pending leave, certificates to sign, stale backup), latest term and national exam results; verified live 11/12/2026
- [~] **R-39** Free-tier hosting on Oracle VM + Cloudflare Tunnel, with encrypted backups to R2 and the school's Drive, monthly restore test, and System health card (§2a, §8) — Dockerfile, `compose.prod.yml` (config validated), Caddyfile, `.env.production.example`, CI workflow and `docs/deploy.md` written, and the System health card reads backup and restore status (verified live); the images were never built and nothing is deployed yet

---

## 7. Roles and permissions

| Capability | Principal | Admin Clerk | Class Teacher |
|---|---|---|---|
| View all records / reports | ✅ | ✅ | Own class(es) only |
| Create/edit students & staff | ✅ | ✅ | ❌ |
| Mark student attendance | ✅ | ✅ | Own class |
| Enter term marks | ✅ | ✅ | Own class / own subjects |
| Lock/unlock a term's marks | ✅ | ❌ | ❌ |
| Staff attendance & leave | ✅ (approve) | ✅ (enter) | Own leave request |
| National exam results | ✅ | ✅ | View |
| Timetable edit | ✅ | ✅ | View |
| Issue certificates | ✅ (sign-off) | ✅ (draft) | ❌ |
| Users, settings, backups | ✅ | ❌ | ❌ |

Enforce on the **server** (every server action and route handler checks role + scope). UI
hiding is not security. Centralise in `lib/auth/permissions.ts`.

Once a term's marks are locked, edits require Principal unlock and are written to `AuditLog`.

---

## 8. Security, privacy and backups

- Data is about **children**: names, DOB, guardians' phone numbers, conduct notes. Treat it as sensitive under Sri Lanka's Personal Data Protection Act (No. 9 of 2022).
- HTTPS only; secure, httpOnly, sameSite cookies; rate-limit login; lock account after repeated failures.
- Passwords hashed with argon2/bcrypt; no default passwords in production; force change on first login.
- Never log personal data or marks to the console in production.
- No student data in the repo: seed scripts use **fake** data only (`prisma/seed.ts` with faker, Sri Lankan-style names).
- Backups (all free, see §2a):
  - Nightly 1:00 AM `pg_dump -Fc`, encrypted with `age` before it leaves the VM; the key is stored offline by the developer **and** the Principal.
  - Keep 7 daily + 4 weekly on the VM; 14 daily + 12 monthly + one per year forever on R2; weekly copy to the school's Google Drive.
  - Back up the uploaded photo/certificate files the same way.
  - **Test restore monthly** (`scripts/restore-test.sh`: restore into a throwaway container and run row-count checks). Record the result on the System health card.
  - `docs/backup.md` must let a stranger rebuild the whole system on a fresh free VM, or on the Neon fallback, in under an hour.
- `.env` holds secrets; commit only `.env.example`.

---

## 9. Build phases

| Phase | Scope | Requirements |
|---|---|---|
| **0. Foundation** | Repo, Docker Compose, Prisma schema, auth + roles, layout with branding, settings, audit log | R-32, R-36, R-37 |
| **1. Registry** | Students, guardians, staff, enrolments, promotions, Excel import | R-01–R-05, R-35 |
| **2. Search** | Global search bar + filters | R-25–R-29 |
| **3. Term exams** | Marks grid, ranks, averages, grade distribution, progress, PDF mark sheets | R-16–R-20, part R-34 |
| **4. Attendance** | Students + staff + leave, summaries | R-12–R-15 |
| **5. Timetable** | Assignments, slot editor with clash detection, teacher/class/master prints, relief | R-06–R-11 |
| **6. National exams** | Scholarship, O/L, A/L import + analysis, trend reports | R-21–R-24 |
| **7. Co-curricular & certificates** | Activities, conduct, leaving/character certificates | R-30, R-31 |
| **8. Hardening & handover** | Exports everywhere, dashboard, backups, performance on 30 years of data, user manual, training | R-33, R-34, R-38, R-39 |

Set up the free hosting and nightly backups in **Phase 0** and deploy to it from the start, so
the school can try each module as it lands and the backups are proven before real data arrives.

Term exams come before timetable because they are what the Principal will feel first; the
timetable is the most complex module and benefits from stable staff/subject data.

---

## 10. Open questions for the Principal

Track answers here; don't guess on these.

1. Medium of instruction: Tamil, English, Sinhala, or more than one? (affects class records, scholarship cut-offs, and report language)
2. Should printed reports be in English only, or also Tamil/Sinhala?
3. Exact term-exam grade bands (A/B/C/S/W cut-offs). Do they differ by grade?
4. How should an absent subject affect total, average and rank?
5. Periods per day and per week, by grade (primary vs secondary).
6. Which rooms exist? (needed for classroom clash detection)
7. How much historical data (2010–2025) exists, and in what form: registers, Excel, paper? Who will key in paper records?
8. Leaving/Character certificate wording and serial number format (bring a sample).
9. Will class teachers mark attendance on their own phones? Is there school Wi-Fi?
10. ~~Hosting~~ **Decided: free services only (§2a).** Still to confirm: does the school have a domain? If not, use a free subdomain, or ask if it will pay for a `.lk` / `.com` domain, which is the only likely cost.
11. Who are the initial users (names + roles)?
12. Roughly how many students per year (now and in the past)? This is used for the storage budget.
13. Whose Google account should hold the school's backup copy? It must be a school account, not the developer's.
14. Does a **Late** mark count as present for attendance %? The Figma design currently assumes yes (attendance % = (school days − absent) ÷ school days). Late is still reported separately.
15. Class Teachers may correct their class attendance register for the last 7 days (Admin Clerk and Principal: any date). Confirm this policy, and the staff start time used for lateness (07:30).
16. Bell times for each period (needed on timetable printouts), and any rule for sharing relief fairly between teachers.
17. National exam results: confirm the year label to store (exam year or results year), and the exact subject names used for the first language and Mathematics, because the A/L qualification check recognises them by name.
18. Who will hold the `age` private key for backups? The plan is the developer and the Principal (CLAUDE.md §8). Confirm both, and whether the Principal prefers a sealed paper copy.
19. Should a Class Teacher see only this year's class, or also pupils they were class teacher of in past years? Today it is all years (a teacher linked to 6-A sees 119 students across their past classes, 28 in this year's class). Confirm before real teacher accounts are handed out.

---

## 11. Repo layout

```
app/
  (auth)/login/
  (dashboard)/
    students/  staff/  search/  attendance/  exams/  national-exams/
    timetable/  activities/  certificates/  reports/  settings/
  api/            # only where a route handler is needed (file downloads, imports)
components/       # ui/ (shadcn), tables/, forms/, print/
lib/
  auth/           # session, permissions.ts
  db.ts           # Prisma client singleton
  domain/         # pure functions: grading.ts, ranking.ts, attendance.ts, timetable.ts, nic.ts
  reports/        # pdf/ and excel/ builders
  validation/     # zod schemas
prisma/           # schema.prisma, migrations/, seed.ts
scripts/          # backup.sh, restore-test.sh, import/
docs/             # proposal.pdf, backup.md, user-manual.md, import-templates/
public/brand/     # logo.png
tests/
```

---

## 12. Coding conventions for Claude

- TypeScript strict. No `any` without a comment explaining why.
- **Business rules live in `lib/domain/` as pure functions with unit tests** (grading, ranking with ties, attendance %, period totals, clash checks, NIC validation, O/L qualification). UI and DB code call these; never duplicate the logic in components.
- Every server action: validate with Zod → check permission → do work in a transaction where several rows change → write AuditLog when required → `revalidatePath`.
- Never compute a rank or average in the browser for anything that will be printed; reports read from the same server queries the screens use.
- Dates: store as `date` (no time) for attendance/leave; display as `DD/MM/YYYY` (Sri Lankan convention). Timezone `Asia/Colombo`.
- Names: keep `fullName` and `nameWithInitials` (Sri Lankan documents use both).
- Every list view: server-side pagination, sort and filter; must stay fast with ~30 years × ~1,000+ students.
- Every printable view: check A4 portrait (and landscape for master timetable) before marking done.
- Migrations: never edit an applied migration; add a new one.
- When a requirement is finished, tick it in §6 in the same change.
- When unsure about a school rule, add it to §10 rather than inventing one.
- **Framework versions (read before coding):** Next.js 16.5 with Cache Components on — Middleware is now `proxy.ts`; any read of cookies/DB in a page must sit inside `<Suspense>` (the `(dashboard)` layout and `loading.tsx` provide this); read `node_modules/next/dist/docs/` for APIs. Prisma 7.10: client is generated to `lib/generated/prisma` (gitignored, `npm install` regenerates it), uses `@prisma/adapter-pg`, and the DB URL lives in `prisma.config.ts`, not the schema. Seed scripts must not import `lib/db.ts` (it is `server-only`).
- **NIC day numbers** treat February as 29 days in every year (day 060 = 29 Feb); `lib/domain/nic.ts` handles this.
- **Low-memory dev machine:** if `npm install` crashes with "heap out of memory", run it with `NODE_OPTIONS="--max-old-space-size=768 --max-semi-space-size=2"`.

### Commands

```bash
npm run dev            # Next.js dev server
npm run lint && npm run typecheck
npm test               # Vitest unit tests (lib/domain)
npx prisma migrate dev # schema changes (creates a new migration)
npm run db:migrate     # apply migrations (prisma migrate deploy)
npm run db:seed        # reference data + starter accounts (prints temporary passwords once)
npm run db:seed-demo   # DEV ONLY: ~1,300 fake students 2018–2026, staff, results (add `-- --reset` to remove)
# Local development uses a locally installed PostgreSQL 16 — no Docker (decided 05/12/2026).
# Set DATABASE_URL in .env (copy .env.example). See README.md for first-time setup.

# production (Oracle VM, arm64)
docker compose -f compose.prod.yml up -d --build
docker compose -f compose.prod.yml exec app npx prisma migrate deploy
scripts/backup.sh       # manual backup (cron runs it nightly)
scripts/restore-test.sh # monthly restore check
```

### Definition of done
Feature works for the right roles only, is validated server-side, has domain-logic tests,
prints/exports correctly if it's a report, performs well with seeded multi-year data, and its
`R-xx` box is ticked.