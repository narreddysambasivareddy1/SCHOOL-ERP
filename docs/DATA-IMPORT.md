# Data import and school migration

Menu: **Administration → Data import** (school admins, organization admins/principals, campus admins).

## How it works
1. Pick what to load. Each kind of data has a **Sample file** button with the real columns and two example rows. The same samples are in `docs/import-samples/`.
2. Upload a CSV. In Excel: File → Save As → CSV UTF-8. Up to 5000 rows per file.
3. **Match columns.** The screen guesses which of your columns is which, including common names from other systems (Adm No, Std, Div, DOB, Father Mobile...). Change any guess with the drop-down. Required fields are flagged.
4. **Check file.** Every row is validated and nothing is saved. You see how many rows will be added, updated or left alone, and a list of problem rows (row number and reason). The list can be downloaded.
5. **Import now.** By default one bad row stops the whole import, so data is never half-loaded. Tick "Import the good rows and skip the bad ones" to load the valid rows.

## What can be imported
Academic years, classes (with stage), sections, subjects, departments, designations, staff, students (with up to two guardians and their class and section), fee heads, fee structure, library books, inventory items.

## Moving an existing school
Import in this order: academic years → classes → sections → subjects → departments → designations → staff → students → fee heads → fee structure → library → inventory.
- Existing admission numbers and employee codes are kept. If left blank, the system generates them.
- Tick **Create missing records** to build classes, sections, departments, designations, fee heads and inventory categories straight from the student, staff, fee and inventory files.
- Tick **Update existing records** to change records that already have the same code. Otherwise they are skipped.
- Guardians are matched by phone number, so siblings share one guardian record.
- Dates: choose Day/Month/Year or Month/Day/Year to match the file. `2026-04-01` always works.
- Take a database backup before a large import (`scripts/deploy.sh backup` or `scripts/backup-postgres.ps1`).

## Not covered
- Excel files (.xlsx) directly. Save as CSV first.
- Historical payments, attendance, marks, and fee dues. Only masters are imported.
- Undo. There is no one-click rollback; restore from the backup if needed. Every import is written to the audit log with its counts.
- Photos and documents.
- Teacher-to-subject assignments and timetables.
