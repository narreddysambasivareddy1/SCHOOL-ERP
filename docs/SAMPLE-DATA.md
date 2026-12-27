# Sample school (Nursery to Class 10)

Invented demo data for showing the whole system end to end. It is clearly marked: student and employee codes start with `SMP-`. It never changes or deletes existing rows, and it does nothing unless you ask for it.

## How to load it

Option 1, from the screen (needs `ALLOW_DATA_RESET=true` in `.env`, then `docker compose up -d --build api frontend`):
Settings > Demo and data reset > **Add the sample school** > type `LOAD SAMPLE SCHOOL`. A database backup is taken first; if it fails nothing is changed. It is refused when the database holds more than one organization.

Option 2, at start-up: set `SEED_SAMPLE_SCHOOL=true` in `.env`, restart the API. It loads once; later starts see the `SMP-` students and skip it.

To start again from a clean demo: use "Reset to fresh sample data" in the same screen (backup first).

## What it adds

| Area | Content |
|---|---|
| Classes | Nursery, LKG, UKG, Grades 1 to 10, sections A and B each, with stage set |
| Subjects and staff | 11 subjects by stage; 38 teachers, accountants, librarian, receptionist, 4 drivers; teacher assignments per section and subject |
| Students | 10 per section (about 260), with a father as primary guardian, roll numbers, enrolments |
| Attendance | About 30 school days per section (some sections left unmarked today), corrections, staff attendance |
| Timetable | Conflict-free Monday to Friday schedule, substitutions, weekly lesson plans, class diary, homework with submissions |
| Exams | Unit Test 1 and Term 1 (published, all marks), Unit Test 2 (draft, part marks), Half Yearly (draft, empty) |
| Fees | Fee structure per class, receipts with a mix of paid, part paid and unpaid, failed and pending attempts |
| Payroll and accounts | 3 payroll runs with payslips, chart of accounts, cash and bank accounts, balanced journal entries |
| Admissions | 40 enquiries with follow-ups, 25 registrations |
| Leave and calendar | Leave types and requests, holidays, PTMs, sports day, exams; 8 announcements |
| Library, inventory, transport | About 150 books and 60 issues (some overdue); 40 inventory items (10 low stock) with movements; vehicles, routes, stops, 2 weeks of trips |
| Website | Pages, banners, gallery, events, navigation, branding |

## Not included, on purpose

- Student documents (they need real stored files).
- Notification outbox rows (so nothing is sent).
- Passwords or logins for the sample teachers, students and parents. Use the existing demo accounts.
- Growth percentages, fee targets and photos: no source data for them.

## Status

Written without a compiler. The files were checked by script against the entity classes (property names, entity sets, enums), but the first real compile is your Docker build. Each area is isolated: if one fails at run time it is logged as `[sample] <area> failed` and the rest still load.
