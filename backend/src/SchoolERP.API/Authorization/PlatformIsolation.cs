using System.Security.Claims;

namespace SchoolERP.API.Authorization;

/// <summary>
/// A platform administrator token is valid for /api/platform only.
/// It must not authorize school, campus, or student operations.
/// </summary>
public static class PlatformIsolation
{
    public static bool BlocksSchoolApi(ClaimsPrincipal user, PathString path)
    {
        if (user?.Identity?.IsAuthenticated != true) return false;
        if (!user.HasClaim("platform_admin", "true")) return false;
        return path.StartsWithSegments("/api") && !path.StartsWithSegments("/api/platform");
    }
}
