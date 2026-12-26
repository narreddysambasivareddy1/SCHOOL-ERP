# Stages 1-8 report

Branch: `feature/edpulse-premium-merged`. Nothing was pushed. Your database was backed up before work started (outside the repository).

**Important:** this workspace has no .NET SDK or Docker, so **all backend changes (stages 2-7) are not compiled and their tests are not run**. The frontend builds (`ng build` passes). Before using the backend, run `scripts\verify-backend.ps1` on your machine. Fix any compile error it shows before deploying.

Also take a fresh database backup before the next `docker compose up --build api`: Stage 4 adds a migration (`AddMarkEntryUniqueIndex`) that runs at start-up. It marks older duplicate mark rows as deleted (it deletes nothing) and adds a unique index.

## Stage 1 - merge and menu
Merged mainline dashboard into the premium branch, restored the original shell and styles, grouped colour menu built from one role-based list (`core/nav/nav-items.ts`). Library, Inventory and others have menu links by role. You confirmed this stage.

## Stage 2 - attendance
New `GET attendance/roster` returns the current students of the chosen section (section-checked). The marking screen uses it, so only that section's students appear. Tests added.

## Stage 3 - fees
Search by name or admission number, payment form (method list, amount checks, no overpayment), dues tab with class filter, access limited to Accountant and admins; students and parents see only their own. Tests added.

## Stage 4 - exams
- Marks grid: pick exam, class, section, subject; the whole class is listed with existing marks and saved in one request. Teachers only see classes and subjects assigned to them.
- No duplicates: saving updates the one row; older duplicates are retired; a unique index prevents new ones. Publishing needs marks.
- Marksheet: one line per subject, with student name, admission number, class, total and percentage, plus Print. Students and parents see their own published results only.
- Tests added (duplicates, marks sheet and assignment rule, marksheet content).

## Stage 5 - students and staff
Student edit and staff edit screens already existed. Salary: there is no fixed 35,000 in this branch; the salary field is required on create and edit, and payroll refuses staff with no salary. Added: guardians list in the student profile with add and edit (one primary guardian enforced), and a fix so the edit form updates the primary guardian rather than the first one.

## Stage 6 - leave
Apply form and own history existed. Added: balance per leave type (allowance, taken, pending, left), overlap check, balance check, one-calendar-year rule, day counts, OrganizationAdmin treated as a leave approver like the route list says. Test added.

## Stage 7 - audit names and integration keys
- Audit "unknown": tokens carry the short `email` claim but code read the long claim name, so every actor was empty. The claim is now mapped once at sign-in (`Program.cs`). Old rows that already say "unknown" stay as they are.
- Integration keys: the server already kept stored secrets when masked values came back. The screen now has one input per setting, secret fields blank to keep, and clear messages. Invalid JSON returns a clear error.

## Stage 8 - menus, layout, states
Menu roles match the route guards (checked in Stage 1). Loading, empty and error states added to announcements, substitutions and accounting; small-screen rule makes wide tables scroll. **Not done:** a full click-through of every menu as every role in a browser, since that needs the rebuilt app and test logins for each role. Screens still lacking a loading state: diary, communications, lesson plans, timetable, CMS admin, enquiry desk.

## How to check in the browser
Rebuild: `docker compose up -d --build` then `docker compose restart nginx`, hard refresh (Ctrl+F5).
- Attendance: pick class and section, Start; only that section's students show.
- Fees: search a name or code, collect a payment, try an over-payment (blocked), open Dues.
- Examinations: create exam, Enter marks, save twice (still one row), Marksheet, Print, Publish.
- Students: open a profile, Guardians, Add guardian / Edit.
- Leave: see balances, apply twice for the same dates (second is refused).
- Audit trail: do any change, the Actor column shows your email.
- Integrations: edit a field, leave secret blank, Save, secret stays.

## Multi-branch and deployment work (after Stage 8)

Built: Principal (`OrganizationAdmin`) overview page, branch switcher, org-admin school session fix, demo branch "Bright Future Riverside Branch" and `principal@school.edu`, class Stage field (new migration `AddClassStage`), "All branches" hidden when there is one school, `STORAGE_ROOT` setting for uploads, `scripts/deploy.sh`, `docs/DEPLOYMENT-CASES.md`.

Not built: pre-school observation assessment, cloud object storage adapters, licence-driven feature switches, many databases in one instance.

Not verified: the backend was not compiled and no backend tests were run in this environment. The Docker build and `scripts\verify-backend.ps1` are the first real check. The new migration and seed run when the API starts, so take a database backup first.

## Bulk import and migration tool

Added Administration → Data import (`ImportController`, `ImportCatalog`, `features/import/data-import.component.ts`). Twelve kinds of master data, sample CSVs (`docs/import-samples/`), column matching with legacy-name guessing, check-before-save, all-or-nothing by default, audit entry per import. Guide: `docs/DATA-IMPORT.md`.

Not verified: the backend code was not compiled and has no tests; the frontend builds. Excel files, historical transactions and one-click undo are not included.

## Demo and data reset
Settings → Demo and data reset (`MaintenanceController`, `data-reset.component.ts`). Backs up with pg_dump first (API image now installs postgresql-client; new `backups_data` volume), then either reloads the sample data or clears all school data keeping logins. Off unless `ALLOW_DATA_RESET=true`. Not compiled or run here; test on a copy first.
