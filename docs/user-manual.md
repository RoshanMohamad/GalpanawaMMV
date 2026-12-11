# Galpanawa MMV School System: user manual

For the Principal, the Admin Clerk and Class Teachers. Sign in with your username and password; the first time you must choose a new password. Your role decides what you see.

## Who can do what

| | Principal | Admin Clerk | Class Teacher |
|---|---|---|---|
| See records and reports | All | All | Own class only |
| Add or edit students and staff | Yes | Yes | No |
| Mark attendance | Yes | Yes | Own class |
| Enter term marks | Yes | Yes | Own class |
| Lock or unlock a term | Yes | No | No |
| Approve leave | Yes | No (enters it) | Requests own leave |
| Timetable | Edit | Edit | View |
| Certificates | Sign | Draft | No |
| Users, settings, System health | Yes | No | No |

## Dashboard

Shows today's attendance, staff on leave, things that need attention (unmarked registers, leave waiting for approval, certificates waiting for the Principal's signature, a late backup) and the latest term and national exam results. Click **Open** beside a task to go straight there.

## Students and staff

- **Students**: add, edit, set guardians, promote a class at year end (promote, repeat or mark as left for each student). Nothing is ever deleted; records are kept for 2010 to 2040.
- **Staff**: add, record qualifications, promotions, and exit (transfer, retirement, resignation). Exit turns off the person's sign-in.
- **Import**: Students, staff and past exam results can be loaded from Excel. Download the template, fill it in, run **Check only** first, fix the rows it reports, then import.

## Search

The search box at the top finds a student by name (even part of it), admission number, NIC or exam index number. Staff are found by name or NIC. Use **Search** for filters such as "11-A in 2018" or "students with an A in Maths".

## Attendance

1. **Attendance**, choose the class and date (today is the default). Everyone starts as Present. Tap a name to change to Absent or Late. Press **Submit**.
2. Teachers can correct their own class for the last 7 days; the Clerk and Principal can correct any date. Weekends, holidays and future dates cannot be marked.
3. **Reports**: monthly, term or year percentages per student and class. Export Excel or PDF. For one month there is also a printable **Register** (students down, days across).
4. **Staff**: record arrival and departure; **Leave**: request, approve, reject.

Days with no register are never counted as present.

## Term exams

Open **Term Exams**, choose class, subject and term, and type marks into the grid (arrow keys and Enter move between cells; it saves as you go). Type **AB** for absent. Ranks, averages and grade counts update automatically. Print the class mark sheet or a student report card as PDF. The Principal can lock a term; editing a locked term needs an unlock, and every such edit is logged.

## National exams

Grade 5 Scholarship, O/L and A/L results are imported from Excel or typed in one at a time. Pass or fail, A/L qualification and pass rates are worked out for you. Z-score, district and island ranks come from the official results and are never calculated. **Trends** shows pass rates year by year.

## Timetable

Assign each teacher's subjects and classes, then place periods in the class grid. The system refuses a teacher or room that is already booked, and stops a subject going over its weekly periods. Print teacher, class and master timetables. When a teacher is on leave, **Relief** lists free teachers for each period.

## Activities, conduct and certificates

Record sports, clubs, prefect posts and awards, and conduct notes. Leaving and Character certificates: the Clerk drafts, the Principal signs, then print the A4 PDF. A serial number is never reused. A copy that is not signed shows a DRAFT banner.

## For the Principal only

- **Settings**: grade bands, periods per day, leave types, streams, O/L rule, scholarship cut-offs, school calendar, users.
- **System health**: database size, last backup and last restore test. Red means act now (see docs/backup.md).

## If something looks wrong

Write down the page and what you clicked, then tell the developer. Do not share your password. Never send student lists by WhatsApp or email; use the printouts.
