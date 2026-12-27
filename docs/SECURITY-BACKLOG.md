# Security backlog (to work after all modules are complete)

Re-verified against the code on 2026-12-27. Nothing below has been fixed yet. The backend has never been compiled or tested by the author of this list, so every fix needs a Docker build and `scripts\verify-backend.ps1` before it is trusted.

Standing rules for this work: back up the database outside the repo first; never change existing database passwords; never delete `.env`; never push without being asked; use a disposable database for tests; check each finding in the code again before fixing it. Backups must stay in GitHub (see S-2).

## Summary

| # | Priority | Finding | Where | Status |
|---|---|---|---|---|
| S-1 | P0 | Demo seeder runs on every API start, recreates demo users with the default demo password, and prints the logins to the console | `backend/src/SchoolERP.API/Program.cs` (SeedAsync), `Infrastructure/Data/DbSeeder.cs` | Open |
| S-2 | P1 | Database dumps are tracked in Git although `.gitignore` excludes them; they hold password hashes and personal data | `backups/schoolerp-2026-11-19.sql`, `backups/schoolerp-backup.dump`, `schoolerp-backup.dump`; `scripts/Backup-And-Push-Database.ps1` auto-pushes | Open |
| S-3 | P1 | nginx serves HTTP only on port 80; no HSTS or CSP; no `client_max_body_size` (default 1 MB blocks the 8 MB uploads); Postgres (8432) and API (8301) ports are published on the host | `nginx/nginx.conf`, `docker-compose.yml` | Open |
| S-4 | P1 | Branch (school) scope is not enforced on the Schools controller, Employees create/update, Students create/update/get, and Dashboard class distribution. Tenant is checked, so the risk is across branches of one organization | `Controllers/SchoolsController.cs`, `EmployeesController.cs`, `StudentsController.cs`, `DashboardController.cs` | Open |
| S-5 | P2 | Global query filter is only `IsDeleted`; tenant isolation relies on hand-written `TenantId` filters | `Infrastructure/Data/AppDbContext.cs` | Open |
| S-6 | P2 | No refresh tokens or revocation (60 minute access tokens) | auth service | Open |
| S-7 | P2 | Login lockout is in memory only; no global rate limiter | auth service, `Program.cs` | Open |
| S-8 | P2 | Password policy is length 8 only | auth and user services | Open |
| S-10 | P2 | Dev JWT secret and a database password are in `appsettings.Development.json`; 46 files under `backend/.publish-test` are tracked | `backend/src/SchoolERP.API/appsettings.Development.json`, `backend/.publish-test/` | Open |
| I-1 | P1 | Regression: `CampusesController.TryGetScope` returns `schoolId.HasValue`, so the principal token (no `sid`) gets 401 on every Campuses endpoint | `Controllers/CampusesController.cs` | Open |
| B-1 | P1 | Student and employee codes are generated as `count + 1`; a soft-deleted row or concurrent create hits the unique index and returns 500 | `StudentService.CreateStudentAsync`, `EmployeeAuditService.CreateEmployeeAsync`, `RegistrationService` | Open |
| I-2 | P3 | Two student importers exist (the older one in `RegistrationsController`, the newer generic one in `ImportController`) | `RegistrationsController.cs`, `ImportController.cs` | Open |
| F-1 | P2 | Fees and payroll do not post to journals; no fee demand, concession or refund flow | finance modules | Open (functional gap) |
| P-2 | P3 | Dashboard loads all of today's attendance records into memory | `DashboardController.cs` | Open |

Withdrawn: **S-9** (`registrations/import/preview` has no role attribute) was wrong. The controller has a class-level `[Authorize(Roles=...)]` and a scope check; only the CSV template download is anonymous, by design.

## Fix plan, in order

### 1. S-1 Seeder (P0)
- Run migrations always, but run demo-user seeding only on an empty database or when an explicit flag is set (for example `SEED_DEMO_DATA=true`).
- Never print passwords to the console.
- In production, require the first administrator to be created with a password supplied at install time, not from source.
- Done when: starting the API twice on a database with changed passwords leaves them unchanged, and a production start creates no demo users.

### 2. I-1 Principal and Campuses (P1)
- Allow organization-wide tokens (no `sid`) to use Campuses endpoints; take `schoolId` from the route and check it belongs to the token's tenant.
- Done when: `principal@school.edu` can list campuses for each branch and a school admin still cannot reach another school.

### 3. B-1 Code sequences (P1)
- Replace `count + 1` with a per-tenant, per-year sequence (database sequence or a counter row updated in the same transaction), and retry on unique-index conflict.
- Done when: creating, deleting and recreating students and 20 parallel creates all succeed with unique codes.

### 4. S-4 Scope checks (P1)
- Add `SchoolScope.DenyIfOutsideScope` to the listed controllers; add tests that a branch admin gets 403 for another branch of the same organization.

### 5. S-3 Transport and exposure (P1)
- HTTPS with a real certificate, redirect 80 to 443, HSTS, a Content-Security-Policy, and `client_max_body_size` of at least 10 MB.
- Publish Postgres and the API only on the internal Docker network (or bind to 127.0.0.1) in production.

### 6. S-2 Backups kept in GitHub
- Requirement: backups stay in GitHub. So make that safe rather than removing it: private repository only, encrypt dumps before commit (for example `age` or `gpg`) with the key stored outside the repo, keep a retention rule, and run a restore test.
- Untrack the three existing dumps from future commits only after the user agrees; do not rewrite history without approval. Do not use `Backup-And-Push-Database.ps1` as it is.

### 7. S-6, S-7, S-8, S-5 Authentication hardening (P2)
- Refresh tokens with revocation; shorter access tokens.
- Persistent lockout and a global rate limiter on login and public endpoints.
- Password rules (length, common-password check) and forced change of the demo passwords.
- Consider a tenant query filter so a missing `TenantId` condition cannot leak rows.

### 8. S-10, I-2, P-2, F-1 Housekeeping and gaps
- Remove `backend/.publish-test` from Git; keep only placeholder values in tracked config.
- Retire the old student importer in favour of the generic one.
- Aggregate attendance in the database, not in memory.
- Plan the finance flow (demands, concessions, refunds, journal posting) as a module of its own.

## Verification checklist when this work starts
1. Take a database backup outside the repo and a code bundle.
2. `docker compose up -d --build api frontend`, then `scripts\verify-backend.ps1` (compiles and runs the 11 backend test files, never run so far).
3. Run the Playwright smoke suite in `e2e/` for every role.
4. Re-check each finding in the code before changing it, and record the result here.
