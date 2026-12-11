# Galpanawa MMV — School Management System

Student and staff records 2010–2040 for NK/Galpanawa Muslim Maha Vidyalaya.
Project plan and rules: [claude.md](claude.md). Designs: Figma file linked in claude.md §3.

## Local setup (no Docker)

Needs Node.js 24 and PostgreSQL 16 running locally.

1. Create the database (once), e.g. in `psql -U postgres`:
   ```sql
   CREATE DATABASE galpanawa_mmv;
   ```
2. Copy `.env.example` to `.env` and set `DATABASE_URL` with your Postgres password.
3. Install, migrate and seed:
   ```bash
   npm install
   npm run db:migrate     # applies prisma/migrations (includes the pg_trgm search indexes)
   npm run db:seed        # reference data + starter accounts; prints temporary passwords once
   ```
4. Run:
   ```bash
   npm run dev            # http://localhost:3000
   ```
   Sign in as `principal` with the printed temporary password; you will be asked to set your own.

## Checks

```bash
npm run lint && npm run typecheck
npm test                 # Vitest unit tests for lib/domain
```

## What is built (Phase 0)

- Sign-in with database sessions, account lockout, forced password change, role-based sidebar
- Central permissions (`lib/auth/permissions.ts`), checked in every page and server action
- Settings: grade bands (versioned by year), attendance/exam rules, periods, leave types, A/L streams,
  O/L qualification rule, scholarship cut-offs, users & roles, audit log viewer, system health
- Audit log written in the same transaction as each change
- Business rules with tests: grading, ranking with ties, attendance %, NIC parsing, dates
- Full Prisma schema for all modules (later phases build the screens)

## What is built (Phase 1, in progress)

- Students: searchable list (server-side paging, year/class filters), add/edit, guardians, class history, leaving date
- Classes per year, copy classes to a new year, year-end promotion with per-student exceptions
- Staff: list, add/edit, qualifications, promotion history, transfer/retirement/resignation
- Excel import of students (`/students/import`): downloadable template, "check only" mode, per-row problem report
- Class Teachers only see students in classes where they are the class teacher
- Verified against a live database (sign-in, registry flows, promotion, Excel import, own-class scoping)
- Phase 2 search: `/search` plus live suggestions in the top bar; `npm run db:seed-demo` loads fake multi-year data for trying it
- Phase 3 term exams: marks grid with autosave, ranks, averages, grade distribution, progress, term lock, PDF/Excel mark sheets and report cards; subjects under Settings
- Phase 4 attendance: mobile-first class register (exceptions only), class attendance reports with Excel/PDF, staff arrival log, leave requests with Principal approval and monthly summary; school calendar (term dates, holidays) under Settings
- Phase 5 timetable: teaching assignments with weekly load, editable class timetable with clash detection, teacher and master timetables, daily relief, PDF prints; `npm run db:seed-demo-timetable` fills a demo timetable
- Phase 6 national exams: Scholarship, O/L and A/L results with cut-off comparison, A/L qualification, subject pass rates, year-by-year trends, Excel import and entry, Excel export
- Phase 7 activities and certificates: sports, clubs, prefects, awards and conduct remarks; Leaving and Character certificates with serial numbers, Clerk drafts and Principal signs, PDF print
- Phase 8 hardening: Principal dashboard (today's attendance, staff on leave, tasks, latest exam results), monthly attendance register export, System health with backup and restore-test status, backup and restore scripts, Dockerfile, compose.prod.yml, CI workflow, and docs (docs/backup.md, docs/deploy.md, docs/user-manual.md). Not yet run on a real VM.
- Still to do in Phase 1: staff Excel import
