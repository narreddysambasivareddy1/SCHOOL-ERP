# Project completion tracker

Honest status after the 2026-12-08 implementation pass on `feature/organization-campus-foundation`.
COMPLETE means the workflow is implemented, integrated, and verified in this session. Most modules already had API-backed screens before this pass and were not re-verified end to end in a browser.

| Module | Frontend | Backend | Database | Integration | UI | Security | Tests | Remaining work |
|---|---|---|---|---|---|---|---|---|
| Auth and shell | Partial | Partial | Complete | Partial | Partial | Not verified | Passed (suite) | CampusAdmin omitted from student directory; several menus wider than API roles |
| Students | Partial | Partial | Complete | Partial | Partial | Not verified | Passed (suite) | List now requires JWT tenant and session school; teachers still receive the full school list |
| Staff | Partial | Partial | Complete | Partial | Partial | Not verified | Passed (suite) | Same tenant and session-school check as students |
| Organization / campuses | Partial | Partial | Complete | Partial | Partial | Not verified | Passed (suite) | Not re-tested in this session |
| Admissions, fees, payroll, exams, attendance, CMS, transport | Partial | Partial | Complete | Partial | Partial | Not verified | Not run per module | UI states added on staff, transport, exams, homework, and leave. Online confirm refuses a successful charge until a live merchant webhook secret exists. Library and inventory are not in the routes. |

## Verification this session

- `dotnet build SchoolERP.sln` succeeded (earlier in the session).
- `npm run build` succeeded (subagent).
- `dotnet test SchoolERP.sln` after the tenant-scope change: 86 passed (69 unit, 17 integration), 0 failed.
