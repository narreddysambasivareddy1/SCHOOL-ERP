using System.Collections.Concurrent;
using System.IdentityModel.Tokens.Jwt;
using System.Security.Claims;
using System.Text;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Configuration;
using Microsoft.IdentityModel.Tokens;
using SchoolERP.Application.DTOs;
using SchoolERP.Application.Interfaces;
using SchoolERP.Infrastructure.Data;

namespace SchoolERP.Infrastructure.Services;

public class AuthService(AppDbContext db, IConfiguration config) : IAuthService
{
    private static readonly ConcurrentDictionary<string, AttemptWindow> FailedLogins = new();
    public async Task<LoginResponse?> LoginAsync(LoginRequest request, Guid? tenantId = null, CancellationToken ct = default)
    {
        var resolvedTenantId = tenantId ?? Guid.Empty;
        if (resolvedTenantId == Guid.Empty && !string.IsNullOrWhiteSpace(request.SchoolCode))
        {
            var slug = request.SchoolCode.Trim().ToLowerInvariant();
            var tenant = await db.Tenants.AsNoTracking()
                .FirstOrDefaultAsync(t => t.Slug == slug && t.IsActive && !t.IsDeleted, ct);
            if (tenant is null) return null;
            resolvedTenantId = tenant.Id;
        }

        if (resolvedTenantId == Guid.Empty) return null;

        var attemptKey = resolvedTenantId + ":" + (request.Email ?? "").Trim().ToLowerInvariant();
        if (IsLocked(attemptKey)) return null;

        var user = await db.Users
            .Include(u => u.UserRoles).ThenInclude(ur => ur.Role)
            .FirstOrDefaultAsync(u => u.TenantId == resolvedTenantId && u.Email == request.Email && u.IsActive, ct);

        if (user is null || !BCrypt.Net.BCrypt.Verify(request.Password, user.PasswordHash))
        {
            RegisterFailure(attemptKey);
            return null;
        }
        FailedLogins.TryRemove(attemptKey, out _);

        var session = await BuildSchoolSessionAsync(user, resolvedTenantId, request.SchoolId, request.CampusId, ct);
        var activeAssignments = user.UserRoles
            .Where(r => r.ExpiresAt is null || r.ExpiresAt > DateTime.UtcNow)
            .Where(r => session is null
                ? !r.SchoolId.HasValue && !r.CampusId.HasValue
                : (!r.SchoolId.HasValue || r.SchoolId == session.SchoolId)
                    && (!r.CampusId.HasValue || r.CampusId == session.CampusId))
            .ToList();

        if (user.UserRoles.Any(r => r.SchoolId.HasValue || r.CampusId.HasValue) && session is null)
            return null;

        user.LastLoginAt = DateTime.UtcNow;
        await db.SaveChangesAsync(ct);

        var roles = activeAssignments.Select(r => r.Role!.Name).Distinct().ToList();
        // An organization-wide administrator (principal) works inside one school at a time, but the
        // token carries no school claim, so every school of the organization stays reachable.
        var organizationWide = activeAssignments.Any(r => r.Role!.Name == "OrganizationAdmin" && !r.SchoolId.HasValue && !r.CampusId.HasValue);
        var token = GenerateToken(user.Id, user.Email, resolvedTenantId, roles, organizationWide ? null : session);
        var expiry = int.Parse(config["Jwt:ExpiryMinutes"] ?? "60");

        return new LoginResponse(token, "Bearer", expiry * 60,
            new UserDto(user.Id, user.Email, user.FirstName, user.LastName, roles),
            session);
    }

    public async Task<LoginResponse?> SwitchSchoolAsync(Guid userId, Guid tenantId, Guid schoolId, CancellationToken ct = default)
    {
        var user = await db.Users
            .Include(u => u.UserRoles).ThenInclude(ur => ur.Role)
            .FirstOrDefaultAsync(u => u.Id == userId && u.TenantId == tenantId && u.IsActive, ct);
        if (user is null) return null;

        var active = user.UserRoles.Where(r => r.ExpiresAt is null || r.ExpiresAt > DateTime.UtcNow).ToList();
        var organizationWide = active.Any(r => r.Role!.Name == "OrganizationAdmin" && !r.SchoolId.HasValue && !r.CampusId.HasValue);
        if (!organizationWide) return null;

        var session = await BuildSchoolSessionAsync(user, tenantId, schoolId, null, ct);
        if (session is null || session.SchoolId != schoolId) return null;

        var roles = active.Where(r => !r.SchoolId.HasValue && !r.CampusId.HasValue)
            .Select(r => r.Role!.Name).Distinct().ToList();
        var token = GenerateToken(user.Id, user.Email, tenantId, roles, null);
        var expiry = int.Parse(config["Jwt:ExpiryMinutes"] ?? "60");
        return new LoginResponse(token, "Bearer", expiry * 60,
            new UserDto(user.Id, user.Email, user.FirstName, user.LastName, roles), session);
    }

    private async Task<SchoolSessionDto?> BuildSchoolSessionAsync(
        Domain.Entities.User user, Guid tenantId, Guid? requestedSchoolId, Guid? requestedCampusId, CancellationToken ct)
    {
        var assignments = user.UserRoles
            .Where(r => r.ExpiresAt is null || r.ExpiresAt > DateTime.UtcNow)
            .ToList();

        // Provider administrators are not constrained to one school/campus session.
        // Everyone else, including organization administrators, works inside one school at a time.
        if (assignments.Any(r => r.Role!.Name is "PlatformSuperAdmin"))
            return null;

        var schoolQuery = db.Schools.Where(s => s.TenantId == tenantId && !s.IsDeleted);
        Domain.Entities.School? school;

        if (requestedSchoolId.HasValue)
        {
            school = await schoolQuery.FirstOrDefaultAsync(s => s.Id == requestedSchoolId.Value, ct);
            if (school is null || !assignments.Any(r => !r.SchoolId.HasValue || r.SchoolId == school.Id))
                return null;
        }
        else
        {
            var assignedSchoolId = assignments.FirstOrDefault(r => r.SchoolId.HasValue)?.SchoolId;
            school = assignedSchoolId.HasValue
                ? await schoolQuery.FirstOrDefaultAsync(s => s.Id == assignedSchoolId.Value, ct)
                : await schoolQuery.OrderBy(s => s.Name).FirstOrDefaultAsync(ct);
        }

        if (school is null) return null;

        var schoolAssignments = assignments
            .Where(r => !r.SchoolId.HasValue || r.SchoolId == school.Id)
            .ToList();

        Domain.Entities.Campus? campus = null;
        if (requestedCampusId.HasValue)
        {
            campus = await db.Campuses.FirstOrDefaultAsync(
                c => c.Id == requestedCampusId.Value && c.SchoolId == school.Id
                    && c.TenantId == tenantId && c.IsActive && !c.IsDeleted, ct);
            if (campus is null || !schoolAssignments.Any(r => !r.CampusId.HasValue || r.CampusId == campus.Id))
                return null;
        }
        else
        {
            var assignedCampusIds = schoolAssignments
                .Where(r => r.CampusId.HasValue)
                .Select(r => r.CampusId!.Value)
                .Distinct()
                .ToList();
            if (assignedCampusIds.Count > 1)
                return null;

            if (assignedCampusIds.Count == 1)
            {
                campus = await db.Campuses.FirstOrDefaultAsync(
                    c => c.Id == assignedCampusIds[0] && c.SchoolId == school.Id
                        && c.TenantId == tenantId && c.IsActive && !c.IsDeleted, ct);
                if (campus is null) return null;
            }
        }

        var year = await db.AcademicYears
            .Where(a => a.SchoolId == school.Id && a.TenantId == tenantId)
            .OrderByDescending(a => a.IsCurrent)
            .ThenByDescending(a => a.StartDate)
            .FirstOrDefaultAsync(ct);

        var slug = await db.Tenants.Where(t => t.Id == tenantId).Select(t => t.Slug).FirstAsync(ct);

        return new SchoolSessionDto(
            tenantId, school.Id, school.Name, slug,
            year?.Id, year?.Name,
            school.LogoUrl, school.PrimaryColor,
            school.Locale, school.Currency, school.TimeZone,
            campus?.Id, campus?.Name);
    }

    private static bool IsLocked(string key)
    {
        if (!FailedLogins.TryGetValue(key, out var window)) return false;
        if (DateTime.UtcNow - window.StartedAt > TimeSpan.FromMinutes(15))
        {
            FailedLogins.TryRemove(key, out _);
            return false;
        }
        return window.Count >= 8;
    }

    private static void RegisterFailure(string key)
    {
        FailedLogins.AddOrUpdate(key,
            _ => new AttemptWindow(1, DateTime.UtcNow),
            (_, current) => DateTime.UtcNow - current.StartedAt > TimeSpan.FromMinutes(15)
                ? new AttemptWindow(1, DateTime.UtcNow)
                : current with { Count = current.Count + 1 });
    }

    private sealed record AttemptWindow(int Count, DateTime StartedAt);

    private string GenerateToken(Guid userId, string email, Guid tenantId, IEnumerable<string> roles, SchoolSessionDto? session)
    {
        var key = new SymmetricSecurityKey(Encoding.UTF8.GetBytes(config["Jwt:Secret"]!));
        var creds = new SigningCredentials(key, SecurityAlgorithms.HmacSha256);
        var expiry = int.Parse(config["Jwt:ExpiryMinutes"] ?? "60");

        var claims = new List<Claim>
        {
            new(JwtRegisteredClaimNames.Sub, userId.ToString()),
            new(JwtRegisteredClaimNames.Email, email),
            new("tid", tenantId.ToString()),
            new(JwtRegisteredClaimNames.Jti, Guid.NewGuid().ToString())
        };
        if (session is not null)
        {
            claims.Add(new Claim("sid", session.SchoolId.ToString()));
            if (session.CampusId.HasValue)
                claims.Add(new Claim("cid", session.CampusId.Value.ToString()));
        }
        claims.AddRange(roles.Select(r => new Claim("role", r)));

        var token = new JwtSecurityToken(
            issuer: config["Jwt:Issuer"],
            audience: config["Jwt:Audience"],
            claims: claims,
            expires: DateTime.UtcNow.AddMinutes(expiry),
            signingCredentials: creds);

        return new JwtSecurityTokenHandler().WriteToken(token);
    }
}
