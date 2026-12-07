using System.IdentityModel.Tokens.Jwt;
using System.Security.Claims;
using System.Security.Cryptography;
using System.Text;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using Microsoft.IdentityModel.Tokens;
using SchoolERP.Domain.Entities;
using SchoolERP.Infrastructure.Data;
using SchoolERP.Application.Interfaces;

namespace SchoolERP.API.Controllers;

public record PlatformLoginRequest(string Email, string Password);
public record CreateOrganizationRequest(
    string OrganizationName, string Slug,
    string SchoolName, string? PrimaryColor,
    string TimeZone, string Locale, string Currency,
    string AdminEmail, string AdminFirstName, string AdminLastName);
public record UpdateOrganizationRequest(string Name, bool IsActive);
public record ResetAdminPasswordRequest(string AdminEmail);
public record CreatePlatformAdminRequest(string Email, string FirstName, string LastName, string Password);

/// <summary>
/// Platform-level administration — belongs to the software provider, not any tenant.
/// Uses a separate "platform" JWT claim to prevent tenant users from accessing these endpoints.
/// </summary>
[ApiController]
[Route("api/platform")]
public class PlatformAdminController(
    AppDbContext db,
    IConfiguration config,
    IEmailDeliveryService emailDelivery) : ControllerBase
{
    // ── Authentication ──────────────────────────────────────────────────────

    [HttpPost("auth/login")]
    public async Task<IActionResult> Login([FromBody] PlatformLoginRequest req, CancellationToken ct)
    {
        if (string.IsNullOrWhiteSpace(req.Email) || string.IsNullOrWhiteSpace(req.Password))
            return BadRequest(new { error = "Email and password are required." });

        var admin = await db.PlatformAdmins
            .FirstOrDefaultAsync(a => a.Email == req.Email.Trim().ToLowerInvariant() && a.IsActive && !a.IsDeleted, ct);

        if (admin is null || !BCrypt.Net.BCrypt.Verify(req.Password, admin.PasswordHash))
            return Unauthorized(new { error = "Invalid credentials." });

        admin.LastLoginAt = DateTime.UtcNow;
        await db.SaveChangesAsync(ct);

        var token = GeneratePlatformToken(admin);
        return Ok(new
        {
            accessToken = token,
            tokenType = "Bearer",
            expiresIn = 3600,
            admin = new { admin.Id, admin.Email, admin.FirstName, admin.LastName }
        });
    }

    // ── Organizations (Tenants) ─────────────────────────────────────────────

    [HttpGet("organizations")]
    [Authorize(Policy = "PlatformAdmin")]
    public async Task<IActionResult> ListOrganizations(CancellationToken ct)
    {
        var orgs = await db.Tenants
            .OrderBy(t => t.Name)
            .Select(t => new
            {
                t.Id, t.Name, t.Slug, t.IsActive, t.CreatedAt,
                schoolCount = db.Schools.Count(s => s.TenantId == t.Id && !s.IsDeleted),
                userCount = db.Users.Count(u => u.TenantId == t.Id && !u.IsDeleted)
            })
            .ToListAsync(ct);
        return Ok(orgs);
    }

    [HttpGet("organizations/{id:guid}")]
    [Authorize(Policy = "PlatformAdmin")]
    public async Task<IActionResult> GetOrganization(Guid id, CancellationToken ct)
    {
        var org = await db.Tenants
            .Where(t => t.Id == id)
            .Select(t => new
            {
                t.Id, t.Name, t.Slug, t.IsActive, t.CreatedAt,
                schools = db.Schools
                    .Where(s => s.TenantId == t.Id && !s.IsDeleted)
                    .Select(s => new { s.Id, s.Name, s.LogoUrl, s.PrimaryColor, s.TimeZone, s.Locale, s.Currency })
                    .ToList(),
                admins = db.Users
                    .Where(u => u.TenantId == t.Id && !u.IsDeleted &&
                        u.UserRoles.Any(r => r.Role!.Name == "SchoolAdmin" || r.Role!.Name == "PlatformSuperAdmin"))
                    .Select(u => new { u.Id, u.Email, u.FirstName, u.LastName, u.IsActive, u.LastLoginAt })
                    .ToList()
            })
            .FirstOrDefaultAsync(ct);
        return org is null ? NotFound() : Ok(org);
    }

    [HttpPost("organizations")]
    [Authorize(Policy = "PlatformAdmin")]
    public async Task<IActionResult> CreateOrganization([FromBody] CreateOrganizationRequest req, CancellationToken ct)
    {
        if (string.IsNullOrWhiteSpace(req.OrganizationName) || string.IsNullOrWhiteSpace(req.Slug))
            return BadRequest(new { error = "Organization name and slug are required." });
        if (string.IsNullOrWhiteSpace(req.AdminEmail))
            return BadRequest(new { error = "Admin email is required." });

        var slug = req.Slug.Trim().ToLowerInvariant();
        if (await db.Tenants.AnyAsync(t => t.Slug == slug, ct))
            return Conflict(new { error = "A tenant with this slug already exists." });

        var tenantId = Guid.NewGuid();
        var schoolId = Guid.NewGuid();

        var tenant = new Tenant { Id = tenantId, Name = req.OrganizationName.Trim(), Slug = slug, IsActive = true };
        var school = new School
        {
            Id = schoolId, TenantId = tenantId,
            Name = req.SchoolName.Trim(),
            PrimaryColor = req.PrimaryColor,
            TimeZone = string.IsNullOrWhiteSpace(req.TimeZone) ? "Asia/Kolkata" : req.TimeZone,
            DefaultLanguage = "en",
            Locale = string.IsNullOrWhiteSpace(req.Locale) ? "en-IN" : req.Locale,
            Currency = string.IsNullOrWhiteSpace(req.Currency) ? "INR" : req.Currency
        };

        // Ensure the organization-level administrator role exists.
        var adminRole = await db.Roles.FirstOrDefaultAsync(r => r.Name == "OrganizationAdmin", ct)
            ?? new Role { Name = "OrganizationAdmin", Description = "Organization-wide school and campus administrator" };
        if (adminRole.Id == Guid.Empty) db.Roles.Add(adminRole);

        var adminEmail = req.AdminEmail.Trim().ToLowerInvariant();
        if (await db.Users.AnyAsync(u => u.TenantId == tenantId && u.Email == adminEmail, ct))
            return Conflict(new { error = "A user with this email already exists in this organization." });

        // Seed default academic year
        var ay = new AcademicYear
        {
            TenantId = tenantId, SchoolId = schoolId,
            Name = $"{DateTime.UtcNow.Year}-{DateTime.UtcNow.Year + 1}",
            StartDate = new DateOnly(DateTime.UtcNow.Year, 6, 1),
            EndDate = new DateOnly(DateTime.UtcNow.Year + 1, 3, 31),
            IsCurrent = true
        };

        db.Tenants.Add(tenant);
        db.Schools.Add(school);
        db.AcademicYears.Add(ay);

        var rawInvitationToken = Convert.ToBase64String(RandomNumberGenerator.GetBytes(32));
        var invitation = new UserInvitation
        {
            TenantId = tenantId,
            Email = adminEmail,
            FirstName = req.AdminFirstName.Trim(),
            LastName = req.AdminLastName.Trim(),
            RoleName = "OrganizationAdmin",
            TokenHash = Convert.ToBase64String(SHA256.HashData(Encoding.UTF8.GetBytes(rawInvitationToken))),
            ExpiresAt = DateTime.UtcNow.AddDays(7),
            InvitedBy = "platform"
        };
        db.UserInvitations.Add(invitation);
        await db.SaveChangesAsync(ct);

        var inviteUrl = $"{config["App:BaseUrl"] ?? "http://localhost:8380"}/accept-invitation?token={Uri.EscapeDataString(rawInvitationToken)}";
        var emailSent = false;
        if (emailDelivery.IsConfigured)
        {
            emailSent = await emailDelivery.SendAsync(new EmailDeliveryRequest(
                invitation.Email,
                $"Organization administrator invitation - {tenant.Name}",
                $"<p>You have been invited as the organization administrator for {tenant.Name}.</p><p><a href=\"{inviteUrl}\">Accept invitation</a></p>",
                $"Accept invitation: {inviteUrl}"), ct);
        }
        return Ok(new
        {
            tenant.Id, tenant.Name, tenant.Slug,
            schoolId = school.Id,
            invitationId = invitation.Id,
            adminEmail = invitation.Email,
            inviteUrl = emailSent ? null : inviteUrl,
            emailSent,
            note = emailSent
                ? "Invitation email sent. No password was created or returned."
                : "No password was created or returned. Email is not configured; share the invitation URL manually."
        });
    }

    [HttpPut("organizations/{id:guid}")]
    [Authorize(Policy = "PlatformAdmin")]
    public async Task<IActionResult> UpdateOrganization(Guid id, [FromBody] UpdateOrganizationRequest req, CancellationToken ct)
    {
        var tenant = await db.Tenants.FirstOrDefaultAsync(t => t.Id == id, ct);
        if (tenant is null) return NotFound();
        tenant.Name = req.Name.Trim();
        tenant.IsActive = req.IsActive;
        await db.SaveChangesAsync(ct);
        return Ok(new { tenant.Id, tenant.Name, tenant.Slug, tenant.IsActive });
    }

    [HttpPost("organizations/{id:guid}/suspend")]
    [Authorize(Policy = "PlatformAdmin")]
    public async Task<IActionResult> Suspend(Guid id, CancellationToken ct)
    {
        var tenant = await db.Tenants.FirstOrDefaultAsync(t => t.Id == id, ct);
        if (tenant is null) return NotFound();
        tenant.IsActive = false;
        await db.SaveChangesAsync(ct);
        return Ok(new { message = "Organization suspended." });
    }

    [HttpPost("organizations/{id:guid}/activate")]
    [Authorize(Policy = "PlatformAdmin")]
    public async Task<IActionResult> Activate(Guid id, CancellationToken ct)
    {
        var tenant = await db.Tenants.FirstOrDefaultAsync(t => t.Id == id, ct);
        if (tenant is null) return NotFound();
        tenant.IsActive = true;
        await db.SaveChangesAsync(ct);
        return Ok(new { message = "Organization activated." });
    }

    [HttpPost("organizations/{id:guid}/reset-admin")]
    [Authorize(Policy = "PlatformAdmin")]
    public async Task<IActionResult> ResetAdminPassword(Guid id, [FromBody] ResetAdminPasswordRequest req, CancellationToken ct)
    {
        var user = await db.Users.FirstOrDefaultAsync(u =>
            u.TenantId == id && u.Email == req.AdminEmail.Trim().ToLowerInvariant() && !u.IsDeleted, ct);
        if (user is null) return NotFound(new { error = "Admin user not found in this organization." });

        var existing = await db.PasswordResetTokens
            .Where(t => t.UserId == user.Id && t.UsedAt == null && !t.IsDeleted)
            .ToListAsync(ct);
        foreach (var token in existing) token.IsDeleted = true;

        var rawToken = Convert.ToBase64String(RandomNumberGenerator.GetBytes(32));
        db.PasswordResetTokens.Add(new PasswordResetToken
        {
            TenantId = id,
            UserId = user.Id,
            TokenHash = Convert.ToBase64String(SHA256.HashData(Encoding.UTF8.GetBytes(rawToken))),
            ExpiresAt = DateTime.UtcNow.AddHours(2),
            IpAddress = HttpContext.Connection.RemoteIpAddress?.ToString()
        });
        await db.SaveChangesAsync(ct);
        var resetUrl = $"{config["App:BaseUrl"] ?? "http://localhost:8380"}/reset-password?token={Uri.EscapeDataString(rawToken)}";
        var emailSent = false;
        if (emailDelivery.IsConfigured)
        {
            emailSent = await emailDelivery.SendAsync(new EmailDeliveryRequest(
                user.Email,
                "School ERP administrator password reset",
                $"<p>A password reset was requested for your organization administrator account.</p><p><a href=\"{resetUrl}\">Reset password</a></p>",
                $"Reset password: {resetUrl}"), ct);
        }
        return Ok(new
        {
            message = "A secure administrator reset link was created.",
            resetUrl = emailSent ? null : resetUrl,
            emailSent,
            note = emailSent
                ? "Reset email sent. No password was created or returned."
                : "No password was created or returned. Email is not configured; share the reset URL manually."
        });
    }

    // ── Platform Admin management ───────────────────────────────────────────

    [HttpGet("admins")]
    [Authorize(Policy = "PlatformAdmin")]
    public async Task<IActionResult> ListAdmins(CancellationToken ct)
    {
        var admins = await db.PlatformAdmins
            .OrderBy(a => a.Email)
            .Select(a => new { a.Id, a.Email, a.FirstName, a.LastName, a.IsActive, a.LastLoginAt, a.CreatedAt })
            .ToListAsync(ct);
        return Ok(admins);
    }

    [HttpPost("admins")]
    [Authorize(Policy = "PlatformAdmin")]
    public async Task<IActionResult> CreateAdmin([FromBody] CreatePlatformAdminRequest req, CancellationToken ct)
    {
        if (string.IsNullOrWhiteSpace(req.Email) || string.IsNullOrWhiteSpace(req.Password))
            return BadRequest(new { error = "Email and password are required." });
        if (req.Password.Length < 8)
            return BadRequest(new { error = "Password must be at least 8 characters." });

        var email = req.Email.Trim().ToLowerInvariant();
        if (await db.PlatformAdmins.AnyAsync(a => a.Email == email, ct))
            return Conflict(new { error = "A platform admin with this email already exists." });

        var admin = new PlatformAdmin
        {
            Email = email,
            FirstName = req.FirstName.Trim(),
            LastName = req.LastName.Trim(),
            PasswordHash = BCrypt.Net.BCrypt.HashPassword(req.Password),
            IsActive = true
        };
        db.PlatformAdmins.Add(admin);
        await db.SaveChangesAsync(ct);
        return Ok(new { admin.Id, admin.Email, admin.FirstName, admin.LastName });
    }

    // ── Platform audit log ──────────────────────────────────────────────────

    [HttpGet("audit")]
    [Authorize(Policy = "PlatformAdmin")]
    public async Task<IActionResult> GetAuditLog([FromQuery] int page = 1, [FromQuery] int pageSize = 50, CancellationToken ct = default)
    {
        var query = db.AuditEvents.OrderByDescending(a => a.OccurredAt);
        var total = await query.CountAsync(ct);
        var items = await query
            .Skip((page - 1) * pageSize).Take(pageSize)
            .Select(a => new { a.Id, a.Actor, a.Action, a.EntityType, a.EntityId, a.OccurredAt, a.IpAddress })
            .ToListAsync(ct);
        return Ok(new { items, total, page, pageSize });
    }

    // ── Helpers ─────────────────────────────────────────────────────────────

    private string GeneratePlatformToken(PlatformAdmin admin)
    {
        var key = new SymmetricSecurityKey(Encoding.UTF8.GetBytes(config["Jwt:Secret"]!));
        var creds = new SigningCredentials(key, SecurityAlgorithms.HmacSha256);
        var claims = new[]
        {
            new Claim(JwtRegisteredClaimNames.Sub, admin.Id.ToString()),
            new Claim(JwtRegisteredClaimNames.Email, admin.Email),
            new Claim("platform_admin", "true"),
            new Claim("role", "PlatformAdmin"),
            new Claim(JwtRegisteredClaimNames.Jti, Guid.NewGuid().ToString())
        };
        var token = new JwtSecurityToken(
            issuer: config["Jwt:Issuer"],
            audience: config["Jwt:Audience"],
            claims: claims,
            expires: DateTime.UtcNow.AddHours(1),
            signingCredentials: creds);
        return new JwtSecurityTokenHandler().WriteToken(token);
    }

    private static string GenerateTemporaryPassword()
    {
        const string chars = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghjkmnpqrstuvwxyz23456789!@#";
        var bytes = RandomNumberGenerator.GetBytes(12);
        return new string(bytes.Select(b => chars[b % chars.Length]).ToArray());
    }
}
