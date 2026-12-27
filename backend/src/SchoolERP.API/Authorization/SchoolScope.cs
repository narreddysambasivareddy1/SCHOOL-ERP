using System.Security.Claims;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using SchoolERP.Infrastructure.Data;

namespace SchoolERP.API.Authorization;

public static class SchoolScope
{
    /// <summary>
    /// Rejects a route school that is outside the caller's tenant, or outside the
    /// school bound to the session (sid) for school-scoped users.
    /// Organization and platform admins have no sid and may use any school in their tenant.
    /// </summary>
    public static async Task<IActionResult?> DenyIfOutsideScope(
        ClaimsPrincipal user, AppDbContext db, Guid schoolId, CancellationToken ct)
    {
        if (!Guid.TryParse(user.FindFirstValue("tid"), out var tenantId))
            return new UnauthorizedResult();

        var inTenant = await db.Schools.AnyAsync(
            s => s.Id == schoolId && s.TenantId == tenantId && !s.IsDeleted, ct);
        if (!inTenant)
            return new NotFoundResult();

        var sessionSchool = user.FindFirstValue("sid");
        if (Guid.TryParse(sessionSchool, out var assignedSchoolId) && assignedSchoolId != schoolId)
            return new ForbidResult();

        return null;
    }
}
