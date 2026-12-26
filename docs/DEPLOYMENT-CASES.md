# Deployment cases

One code base serves every case below. What changes is the `.env` file, the data, and which menu items the logged-in role sees.

## Case 1 — Single school (pre-school to middle school)
- One school in the Schools list. Nothing else to configure.
- The "All branches" menu item and the branch switcher stay hidden while there is only one school.
- Classes can carry a **Stage** (Pre-primary, Primary, Middle, High, Senior secondary), set under Classes & allocation.
- Not built yet: observation-based assessment for pre-school (see "Not built" below).

## Case 2 — Several branches, one database
- Add each branch under Organization → Schools. Give every branch its own classes, staff and fees.
- Sign in as an `OrganizationAdmin` (shown as the Principal). The "All branches" page shows students, staff, today's attendance, this month's fees and open enquiries per branch. The branch switcher in the top bar changes the branch you are working in.
- Branch-level staff are given roles tied to one school, so they only see that branch.

## Case 3 — Several branches, each managed on its own
- Option A: same database, each branch has its own admins (roles tied to one school). Branches cannot see each other.
- Option B: a separate stack per organization (own database, own `.env`, own port). Use this when a customer requires that nobody else's data is on the same server. Run the same compose file in a separate folder with different `POSTGRES_*`, `JWT_SECRET` and ports. Several databases in one PostgreSQL instance is not built; use separate stacks.

## Case 4 — Cloud or on-premises
- Everything runs from `docker-compose.yml`: database, API, frontend, nginx.
- Settings come from `.env` (database password, JWT secret, ports). Uploaded files go to the folder named by `STORAGE_ROOT` (default `/app/private-uploads`, backed by the `uploads_data` volume). To keep files on another disk, a network share or a cloud volume, mount it into the API container and point `STORAGE_ROOT` at it.
- Direct S3 / Azure Blob / Google Cloud Storage upload is **not built**. Use a mounted volume until a customer needs it.
- Scripts (Linux): `scripts/deploy.sh install | upgrade | backup | restore <file> | status`. `upgrade` takes a backup first. On Windows use `scripts/backup-postgres.ps1` and `Start-SchoolERP.ps1`.
- Keep backups off the server. Test a restore on a spare machine before relying on it.

## Not built
- Pre-school observation-based assessment (needs a new data model and screens).
- Direct cloud object storage adapters.
- Offline licence file and licence-driven feature switches. The branch menu hides by actual branch count, not by licence.
- Hosting many separate databases from one running instance.

## Resetting a demo server
Settings → "Demo and data reset" (school and organization admins only).
- Off by default. Add `ALLOW_DATA_RESET=true` to `.env` and run `docker compose up -d api` on a demo or test server. Leave it `false` on a live school.
- Refused when the database holds more than one organization.
- Needs a typed phrase. A `pg_dump` backup is taken first and saved in the `backups_data` volume (download it from the same screen). If the backup fails, nothing is changed.
- **Reset to fresh sample data**: clears everything, including schools, users and changed passwords, and loads the standard demo school again. You are signed out.
- **Clear all school data**: clears students, staff, classes, fees and every other record. Keeps the school, branches, academic years, integration keys and administrator logins. Uploaded files are not deleted.
- Restore a backup: copy it into the db container, then run `pg_restore --clean --if-exists --no-owner -U <user> -d <db>` on it, then restart the API. `scripts/deploy.sh restore <file>` does this on Linux.
