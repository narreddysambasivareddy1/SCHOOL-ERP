# Implementation log

## 2026-12-08

### Inspection

Parallel reviews of the existing repository (no rewrite):

- [Phase 1 architecture inventory](2b1c3ecf-01c1-4bda-8733-175d5b73fa18)
- [Phase 2 RBAC and tenant scope](0bc98e3d-f72c-4eea-beed-32d60f671ac1)
- [Phase 4–6 module gaps](a7fb43d3-1941-4171-bbbb-14a82775a337)
- [Phase 8 builds and tests](a9236390-896c-4250-8d82-3d8bfd9b5bdb)

Baseline before this change: frontend production build passed; backend tests 69 unit + 17 integration passed.

### Changes

- Student and employee list, status, and photo operations require the caller’s JWT tenant (`tid`). A school id from another tenant is not found.
- School-scoped tokens (`sid`) cannot target a different school on those operations. Organization and platform admins have no `sid` and still use schools inside their tenant.
- Status and photo updates match `TenantId` as well as school and record id.
- School dashboard “Student directory” shortcut uses the same `Roles.students` list as the sidebar and `/students` route (adds OrganizationAdmin, FrontOffice, Accountant).

### Files

- `backend/src/SchoolERP.API/Authorization/SchoolScope.cs` (added)
- `backend/src/SchoolERP.API/Controllers/StudentsController.cs`
- `backend/src/SchoolERP.API/Controllers/EmployeesController.cs`
- `backend/src/SchoolERP.Application/Interfaces/IServices.cs`
- `backend/src/SchoolERP.Infrastructure/Services/StudentService.cs`
- `backend/src/SchoolERP.Infrastructure/Services/EmployeeAuditService.cs`
- `backend/tests/SchoolERP.Tests.Unit/StudentServiceTests.cs`
- `backend/tests/SchoolERP.Tests.Unit/EmployeeServiceTests.cs`
- `frontend/src/app/features/dashboard/dashboard.component.ts`

### Migrations

None.

### Known limitations

- A Teacher who is not also a wider directory role now sees only assigned class and section students.
- Fee receipts, payroll finalize, and messages are stored locally. The screens say so. No payment gateway, bank payout, or SMS provider is called.
- Demo seed accounts and the public enquiry `X-Forwarded-For` rate limit were identified and not changed in this pass.
- Full ERP redesign and every module workflow were not finished in this session.

### Tests after the change

`dotnet test SchoolERP.sln --no-restore` after the follow-up exited 0. Unit: 70 passed. Integration: 17 passed. Total 87, 0 failed.

### Follow-up in the same day

- Teacher lists are limited to active assignments.
- Accounting sidebar and route exclude Parent and Student. Audit and Integrations are SchoolAdmin and PlatformSuperAdmin. OrganizationAdmin can use enquiry and registration APIs.
- CampusAdmin still cannot read a student until student records are campus-scoped. That matches the existing unit test.

### 2026-12-08 campus and client address

- Student enrollments have a nullable `CampusId`. Migration `20261208032929_AddEnrollmentCampus` only adds that column, an index, and a foreign key. Existing rows stay null.
- A campus admin can open Students and can read a student only when a current enrollment has a campus. A session campus (`cid`) must match. A student with no campus stays hidden. Creating a student from a campus session stores that campus.
- A teacher who is not also HR or leadership sees only their own employee row.
- Public enquiry OTP uses the connection address for a public caller, and nginx `X-Real-IP` when the connection is a private proxy. A spoofed first `X-Forwarded-For` value is not the rate-limit key.

`dotnet test SchoolERP.sln` after this change: unit 73 passed, integration 17 passed.

### 2026-12-10 school scope on module APIs

SchoolScope.DenyIfOutsideScope now runs first on the school-scoped actions in fees, payroll, accounting, attendance, homework, examinations, transport, leave, communications, dashboard, timetable, calendar, teacher assignments, academic desk, CMS, integrations, enquiries, and registrations. A route school outside the caller tenant, or outside the session school when the token has one, is rejected before the action runs.

Unit tests after this change: 73 passed, 0 failed. The 17 integration tests did not run their assertions because PostgreSQL timed out while the test host opened a connection.

### 2026-12-11 continuation

UI craft states (theme tokens, status icon plus word, skeleton, empty next step, Try again) were applied to staff, transport, examinations, homework, and leave. No API payloads were changed.

`POST api/schools/{schoolId}/fees/online-order/{paymentId}/confirm` refuses to mark a payment Successful. Without a live school payments integration (`IsEnabled`, `IsSandbox=false`, and `ConfigJson.webhookSecret`) it returns 503 and leaves the order Initiated. No `.env` file was changed. Live card charges and live SMS or email are still not operational.

These modules are not VERIFIED. Signed-in browser checks were not run. Library and inventory screens are not in the application routes.

The rest of the master prompt remains open.
