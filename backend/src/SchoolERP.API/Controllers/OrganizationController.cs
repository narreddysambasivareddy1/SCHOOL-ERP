using System.IdentityModel.Tokens.Jwt;
using System.Security.Claims;
using System.Security.Cryptography;
using System.Text;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using SchoolERP.API.Authorization;
using SchoolERP.Domain.Entities;
using SchoolERP.Domain.Enums;
using SchoolERP.Application.Interfaces;
using SchoolERP.Infrastructure.Data;

namespace SchoolERP.API.Controllers;

public record CreateSchoolRequest(string Name, string? PrimaryColor, string TimeZone, string Locale, string Currency);
public record CreateUserRequest(string Email, string FirstName, string LastName, string RoleName, Guid? SchoolId, Guid? CampusId);
public record UpdateUserRequest(string FirstName, string LastName, bool IsActive);
public record AssignRoleRequest(Guid UserId, string RoleName, Guid? SchoolId, Guid? CampusId);
public record SendInvitationRequest(string Email, string FirstName, string LastName, string RoleName, Guid? SchoolId, Guid? CampusId);
public record AcceptInvitationRequest(string Token, string Password);
public record ForgotPasswordRequest(string Email, string SchoolCode);
public record ResetPasswordRequest(string Token, string NewPassword);
public record ChangePasswordRequest(string CurrentPassword, string NewPassword);

[ApiController]
[Route("api/org")]
[Authorize]
public class OrganizationController(
    AppDbContext db,
    IConfiguration config,
    IEmailDeliveryService emailDelivery) : ControllerBase
{
    private Guid TenantId => Guid.Parse(User.FindFirstValue("tid")!);
    private Guid? SessionSchoolId => Guid.TryParse(User.FindFirstValue("sid"), out var g) ? g : null;
    private Guid? SessionCampusId => Guid.TryParse(User.FindFirstValue("cid"), out var g) ? g : null;
    private bool IsOrganizationWide => User.IsInRole("OrganizationAdmin") || User.IsInRole("PlatformSuperAdmin");

    [HttpGet("dashboard")]
    [Authorize(Roles = RoleNames.Leadership)]
    public async Task<IActionResult> GetDashboard(CancellationToken ct)
    {
        var schoolQuery = db.Schools.Where(s => s.TenantId == TenantId && !s.IsDeleted);
        if (!IsOrganizationWide && SessionSchoolId.HasValue)
            schoolQuery = schoolQuery.Where(s => s.Id == SessionSchoolId.Value);

        var schoolIds = await schoolQuery.Select(s => s.Id).ToListAsync(ct);
        var campusQuery = db.Campuses.Where(c => c.TenantId == TenantId && !c.IsDeleted && schoolIds.Contains(c.SchoolId));
        if (!IsOrganizationWide && SessionCampusId.HasValue)
            campusQuery = campusQuery.Where(c => c.Id == SessionCampusId.Value);

        var tenant = await db.Tenants.AsNoTracking().FirstOrDefaultAsync(t => t.Id == TenantId && !t.IsDeleted, ct);
        if (tenant is null) return NotFound();

        return Ok(new
        {
            tenant.Id,
            tenant.Name,
            tenant.Slug,
            tenant.IsActive,
            schoolCount = schoolIds.Count,
            campusCount = await campusQuery.CountAsync(ct),
            userCount = await db.Users.CountAsync(u => u.TenantId == TenantId && !u.IsDeleted, ct),
            studentCount = await db.Students.CountAsync(s => s.TenantId == TenantId && schoolIds.Contains(s.SchoolId) && !s.IsDeleted, ct),
            staffCount = await db.Employees.CountAsync(e => e.TenantId == TenantId && schoolIds.Contains(e.SchoolId) && !e.IsDeleted, ct)
        });
    }

    /// <summary>One row per school the caller may see, with the figures a principal compares across branches.</summary>
    [HttpGet("overview")]
    [Authorize(Roles = RoleNames.Leadership)]
    public async Task<IActionResult> GetOverview(CancellationToken ct)
    {
        var schoolQuery = db.Schools.Where(s => s.TenantId == TenantId && !s.IsDeleted);
        if (!IsOrganizationWide && SessionSchoolId.HasValue)
            schoolQuery = schoolQuery.Where(s => s.Id == SessionSchoolId.Value);

        var schools = await schoolQuery.OrderBy(s => s.Name)
            .Select(s => new { s.Id, s.Name, s.PrimaryColor })
            .ToListAsync(ct);
        var schoolIds = schools.Select(s => s.Id).ToList();

        var today = DateOnly.FromDateTime(DateTime.UtcNow.AddMinutes(330)); // school day in India time
        var now = DateTime.UtcNow;
        var monthStart = new DateTime(now.Year, now.Month, 1, 0, 0, 0, DateTimeKind.Utc);

        var students = await db.Students
            .Where(s => s.TenantId == TenantId && !s.IsDeleted && s.Status == StudentStatus.Active && schoolIds.Contains(s.SchoolId))
            .GroupBy(s => s.SchoolId).Select(g => new { SchoolId = g.Key, Count = g.Count() }).ToListAsync(ct);
        var staff = await db.Employees
            .Where(e => e.TenantId == TenantId && !e.IsDeleted && e.Status == EmployeeStatus.Active && schoolIds.Contains(e.SchoolId))
            .GroupBy(e => e.SchoolId).Select(g => new { SchoolId = g.Key, Count = g.Count() }).ToListAsync(ct);
        var campuses = await db.Campuses
            .Where(c => c.TenantId == TenantId && !c.IsDeleted && schoolIds.Contains(c.SchoolId))
            .GroupBy(c => c.SchoolId).Select(g => new { SchoolId = g.Key, Count = g.Count() }).ToListAsync(ct);
        var attendance = await db.StudentAttendances
            .Where(a => a.TenantId == TenantId && !a.IsDeleted && a.Session!.Date == today && schoolIds.Contains(a.Session.SchoolId))
            .GroupBy(a => a.Session!.SchoolId)
            .Select(g => new
            {
                SchoolId = g.Key,
                Marked = g.Count(),
                Present = g.Count(x => x.Code == AttendanceCode.Present || x.Code == AttendanceCode.Late)
            }).ToListAsync(ct);
        var fees = await db.Payments
            .Where(p => p.TenantId == TenantId && !p.IsDeleted && p.Status == PaymentStatus.Successful
                        && p.PaidAt >= monthStart && schoolIds.Contains(p.SchoolId))
            .GroupBy(p => p.SchoolId).Select(g => new { SchoolId = g.Key, Total = g.Sum(x => x.Amount) }).ToListAsync(ct);
        var enquiries = await db.Enquiries
            .Where(e => e.TenantId == TenantId && !e.IsDeleted && schoolIds.Contains(e.SchoolId)
                        && (e.Status == EnquiryStatus.New || e.Status == EnquiryStatus.Contacted || e.Status == EnquiryStatus.SiteVisit))
            .GroupBy(e => e.SchoolId).Select(g => new { SchoolId = g.Key, Count = g.Count() }).ToListAsync(ct);

        var rows = schools.Select(s =>
        {
            var att = attendance.FirstOrDefault(a => a.SchoolId == s.Id);
            return new
            {
                s.Id,
                s.Name,
                s.PrimaryColor,
                campuses = campuses.FirstOrDefault(x => x.SchoolId == s.Id)?.Count ?? 0,
                students = students.FirstOrDefault(x => x.SchoolId == s.Id)?.Count ?? 0,
                staff = staff.FirstOrDefault(x => x.SchoolId == s.Id)?.Count ?? 0,
                attendanceMarked = att?.Marked ?? 0,
                attendancePresent = att?.Present ?? 0,
                attendancePercent = att is { Marked: > 0 } ? Math.Round(att.Present * 100.0 / att.Marked, 1) : (double?)null,
                feesCollectedThisMonth = fees.FirstOrDefault(x => x.SchoolId == s.Id)?.Total ?? 0m,
                openEnquiries = enquiries.FirstOrDefault(x => x.SchoolId == s.Id)?.Count ?? 0
            };
        }).ToList();

        return Ok(new
        {
            asOf = today,
            organizationWide = IsOrganizationWide,
            totals = new
            {
                schools = rows.Count,
                students = rows.Sum(r => r.students),
                staff = rows.Sum(r => r.staff),
                feesCollectedThisMonth = rows.Sum(r => r.feesCollectedThisMonth),
                openEnquiries = rows.Sum(r => r.openEnquiries)
            },
            schools = rows
        });
    }

    [HttpGet("profile")]
    [Authorize(Roles = RoleNames.Leadership)]
    public async Task<IActionResult> GetProfile(CancellationToken ct)
    {
        var tenant = await db.Tenants.AsNoTracking()
            .Where(t => t.Id == TenantId && !t.IsDeleted)
            .Select(t => new { t.Id, t.Name, t.Slug, t.IsActive, t.CreatedAt })
            .FirstOrDefaultAsync(ct);
        return tenant is null ? NotFound() : Ok(tenant);
    }

    // ── Schools ─────────────────────────────────────────────────────────────

    [HttpGet("schools")]
    [Authorize(Roles = RoleNames.Leadership)]
    public async Task<IActionResult> GetSchools(CancellationToken ct)
    {
        var query = db.Schools
            .Where(s => s.TenantId == TenantId && !s.IsDeleted);
        if (!IsOrganizationWide && SessionSchoolId.HasValue)
            query = query.Where(s => s.Id == SessionSchoolId.Value);

        var schools = await query
            .OrderBy(s => s.Name)
            .Select(s => new
            {
                s.Id, s.Name, s.LogoUrl, s.PrimaryColor, s.TimeZone, s.Locale, s.Currency,
                campusCount = db.Campuses.Count(c => c.SchoolId == s.Id && !c.IsDeleted),
                studentCount = db.Students.Count(st => st.SchoolId == s.Id && !st.IsDeleted),
                staffCount = db.Employees.Count(e => e.SchoolId == s.Id && !e.IsDeleted)
            })
            .ToListAsync(ct);
        return Ok(schools);
    }

    [HttpPost("schools")]
    [Authorize(Roles = RoleNames.Leadership)]
    public async Task<IActionResult> CreateSchool([FromBody] CreateSchoolRequest req, CancellationToken ct)
    {
        if (!IsOrganizationWide) return Forbid();
        if (string.IsNullOrWhiteSpace(req.Name))
            return BadRequest(new { error = "School name is required." });

        var school = new School
        {
            TenantId = TenantId,
            Name = req.Name.Trim(),
            PrimaryColor = req.PrimaryColor,
            TimeZone = string.IsNullOrWhiteSpace(req.TimeZone) ? "Asia/Kolkata" : req.TimeZone,
            DefaultLanguage = "en",
            Locale = string.IsNullOrWhiteSpace(req.Locale) ? "en-IN" : req.Locale,
            Currency = string.IsNullOrWhiteSpace(req.Currency) ? "INR" : req.Currency
        };
        db.Schools.Add(school);

        var ay = new AcademicYear
        {
            TenantId = TenantId, SchoolId = school.Id,
            Name = $"{DateTime.UtcNow.Year}-{DateTime.UtcNow.Year + 1}",
            StartDate = new DateOnly(DateTime.UtcNow.Year, 6, 1),
            EndDate = new DateOnly(DateTime.UtcNow.Year + 1, 3, 31),
            IsCurrent = true
        };
        db.AcademicYears.Add(ay);
        await db.SaveChangesAsync(ct);
        return Ok(new { school.Id, school.Name, school.PrimaryColor, school.TimeZone, school.Locale, school.Currency });
    }

    [HttpPut("schools/{schoolId:guid}")]
    [Authorize(Roles = RoleNames.Leadership)]
    public async Task<IActionResult> UpdateSchool(Guid schoolId, [FromBody] CreateSchoolRequest req, CancellationToken ct)
    {
        if (!IsOrganizationWide) return Forbid();
        var school = await db.Schools.FirstOrDefaultAsync(s => s.Id == schoolId && s.TenantId == TenantId && !s.IsDeleted, ct);
        if (school is null) return NotFound();
        school.Name = req.Name.Trim();
        if (!string.IsNullOrWhiteSpace(req.PrimaryColor)) school.PrimaryColor = req.PrimaryColor;
        if (!string.IsNullOrWhiteSpace(req.TimeZone)) school.TimeZone = req.TimeZone;
        if (!string.IsNullOrWhiteSpace(req.Locale)) school.Locale = req.Locale;
        if (!string.IsNullOrWhiteSpace(req.Currency)) school.Currency = req.Currency;
        await db.SaveChangesAsync(ct);
        return Ok(new { school.Id, school.Name, school.PrimaryColor, school.TimeZone, school.Locale, school.Currency });
    }

    [HttpDelete("schools/{schoolId:guid}")]
    [Authorize(Roles = RoleNames.Leadership)]
    public async Task<IActionResult> DeleteSchool(Guid schoolId, CancellationToken ct)
    {
        if (!IsOrganizationWide) return Forbid();
        var school = await db.Schools.FirstOrDefaultAsync(s => s.Id == schoolId && s.TenantId == TenantId && !s.IsDeleted, ct);
        if (school is null) return NotFound();
        school.IsDeleted = true;
        await db.SaveChangesAsync(ct);
        return Ok(new { message = "School deleted." });
    }

    // ── Users ────────────────────────────────────────────────────────────────

    [HttpGet("users")]
    [Authorize(Roles = RoleNames.Leadership)]
    public async Task<IActionResult> GetUsers([FromQuery] Guid? schoolId, CancellationToken ct)
    {
        var query = db.Users
            .Include(u => u.UserRoles).ThenInclude(ur => ur.Role)
            .Where(u => u.TenantId == TenantId && !u.IsDeleted);

        if (!IsOrganizationWide && SessionSchoolId.HasValue)
            query = query.Where(u => u.UserRoles.Any(r =>
                r.SchoolId == null || r.SchoolId == SessionSchoolId.Value));
        if (!IsOrganizationWide && SessionCampusId.HasValue)
            query = query.Where(u => u.UserRoles.Any(r =>
                r.CampusId == null || r.CampusId == SessionCampusId.Value));

        if (schoolId.HasValue)
            query = query.Where(u => u.UserRoles.Any(r => r.SchoolId == schoolId.Value || !r.SchoolId.HasValue));

        var users = await query
            .OrderBy(u => u.FirstName)
            .Select(u => new
            {
                u.Id, u.Email, u.FirstName, u.LastName, u.IsActive, u.LastLoginAt,
                roles = u.UserRoles
                    .Where(r => !r.IsDeleted && (r.ExpiresAt == null || r.ExpiresAt > DateTime.UtcNow))
                    .Select(r => new { r.Role!.Name, r.SchoolId, r.CampusId })
            })
            .ToListAsync(ct);
        return Ok(users);
    }

    [HttpPost("users")]
    [Authorize(Roles = RoleNames.Leadership)]
    public async Task<IActionResult> CreateUser([FromBody] CreateUserRequest req, CancellationToken ct)
    {
        if (string.IsNullOrWhiteSpace(req.Email) || string.IsNullOrWhiteSpace(req.RoleName))
            return BadRequest(new { error = "Email and role are required." });

        var email = req.Email.Trim().ToLowerInvariant();
        if (await db.Users.AnyAsync(u => u.TenantId == TenantId && u.Email == email, ct))
            return Conflict(new { error = "A user with this email already exists." });

        var role = await db.Roles.FirstOrDefaultAsync(r => r.Name == req.RoleName, ct);
        if (role is null) return BadRequest(new { error = $"Role '{req.RoleName}' not found." });

        var existingInvitation = await db.UserInvitations
            .Where(i => i.TenantId == TenantId && i.Email == email && i.AcceptedAt == null && !i.IsDeleted)
            .ToListAsync(ct);
        foreach (var pendingInvitation in existingInvitation) pendingInvitation.IsDeleted = true;

        var rawToken = Convert.ToBase64String(RandomNumberGenerator.GetBytes(32));
        var invitationTokenHash = Convert.ToBase64String(
            SHA256.HashData(Encoding.UTF8.GetBytes(rawToken)));
        var invitation = new UserInvitation
        {
            TenantId = TenantId,
            Email = email,
            FirstName = req.FirstName.Trim(),
            LastName = req.LastName.Trim(),
            RoleName = role.Name,
            SchoolId = req.SchoolId,
            CampusId = req.CampusId,
            TokenHash = invitationTokenHash,
            ExpiresAt = DateTime.UtcNow.AddDays(7),
            InvitedBy = User.FindFirstValue(JwtRegisteredClaimNames.Sub) ?? "admin"
        };
        db.UserInvitations.Add(invitation);
        await db.SaveChangesAsync(ct);
        return Ok(new
        {
            invitation.Id,
            invitation.Email,
            invitation.FirstName,
            invitation.LastName,
            invitation.ExpiresAt,
            note = "User was not created until the secure invitation is accepted."
        });
    }

    [HttpPut("users/{userId:guid}")]
    [Authorize(Roles = RoleNames.Leadership)]
    public async Task<IActionResult> UpdateUser(Guid userId, [FromBody] UpdateUserRequest req, CancellationToken ct)
    {
        var user = await db.Users.FirstOrDefaultAsync(u => u.Id == userId && u.TenantId == TenantId && !u.IsDeleted, ct);
        if (user is null) return NotFound();
        user.FirstName = req.FirstName.Trim();
        user.LastName = req.LastName.Trim();
        user.IsActive = req.IsActive;
        await db.SaveChangesAsync(ct);
        return Ok(new { user.Id, user.Email, user.FirstName, user.LastName, user.IsActive });
    }

    [HttpPost("users/{userId:guid}/assign-role")]
    [Authorize(Roles = RoleNames.Leadership)]
    public async Task<IActionResult> AssignRole(Guid userId, [FromBody] AssignRoleRequest req, CancellationToken ct)
    {
        var user = await db.Users.Include(u => u.UserRoles)
            .FirstOrDefaultAsync(u => u.Id == userId && u.TenantId == TenantId && !u.IsDeleted, ct);
        if (user is null) return NotFound();

        var role = await db.Roles.FirstOrDefaultAsync(r => r.Name == req.RoleName, ct);
        if (role is null) return BadRequest(new { error = $"Role '{req.RoleName}' not found." });

        var existing = user.UserRoles.FirstOrDefault(r =>
            r.RoleId == role.Id && r.SchoolId == req.SchoolId && r.CampusId == req.CampusId);
        if (existing is not null) return Ok(new { message = "Role already assigned." });

        user.UserRoles.Add(new UserRole
        {
            UserId = userId, RoleId = role.Id,
            SchoolId = req.SchoolId, CampusId = req.CampusId,
            GrantedBy = User.FindFirstValue(JwtRegisteredClaimNames.Sub) ?? "admin"
        });
        await db.SaveChangesAsync(ct);
        return Ok(new { message = "Role assigned." });
    }

    [HttpDelete("users/{userId:guid}/roles/{roleId:guid}")]
    [Authorize(Roles = RoleNames.Leadership)]
    public async Task<IActionResult> RemoveRole(Guid userId, Guid roleId, CancellationToken ct)
    {
        var ur = await db.UserRoles.FirstOrDefaultAsync(r =>
            r.UserId == userId && r.RoleId == roleId &&
            db.Users.Any(u => u.Id == userId && u.TenantId == TenantId), ct);
        if (ur is null) return NotFound();
        ur.IsDeleted = true;
        await db.SaveChangesAsync(ct);
        return Ok(new { message = "Role removed." });
    }

    // ── Invitations ──────────────────────────────────────────────────────────

    [HttpPost("invitations")]
    [Authorize(Roles = RoleNames.Leadership)]
    public async Task<IActionResult> SendInvitation([FromBody] SendInvitationRequest req, CancellationToken ct)
    {
        if (string.IsNullOrWhiteSpace(req.Email) || string.IsNullOrWhiteSpace(req.RoleName))
            return BadRequest(new { error = "Email and role are required." });

        var role = await db.Roles.FirstOrDefaultAsync(r => r.Name == req.RoleName, ct);
        if (role is null) return BadRequest(new { error = $"Role '{req.RoleName}' not found." });

        // Expire any existing pending invitations for this email
        var existing = await db.UserInvitations
            .Where(i => i.TenantId == TenantId && i.Email == req.Email.Trim().ToLowerInvariant() && i.AcceptedAt == null)
            .ToListAsync(ct);
        foreach (var inv in existing) inv.IsDeleted = true;

        var rawToken = Convert.ToBase64String(RandomNumberGenerator.GetBytes(32));
        var tokenHash = Convert.ToBase64String(
            System.Security.Cryptography.SHA256.HashData(System.Text.Encoding.UTF8.GetBytes(rawToken)));

        var invitation = new UserInvitation
        {
            TenantId = TenantId,
            Email = req.Email.Trim().ToLowerInvariant(),
            FirstName = req.FirstName.Trim(),
            LastName = req.LastName.Trim(),
            RoleName = req.RoleName,
            SchoolId = req.SchoolId,
            CampusId = req.CampusId,
            TokenHash = tokenHash,
            ExpiresAt = DateTime.UtcNow.AddDays(7),
            InvitedBy = User.FindFirstValue(System.IdentityModel.Tokens.Jwt.JwtRegisteredClaimNames.Email) ?? "admin"
        };
        db.UserInvitations.Add(invitation);
        await db.SaveChangesAsync(ct);

        var tenant = await db.Tenants.FirstOrDefaultAsync(t => t.Id == TenantId, ct);
        var inviteUrl = $"{config["App:BaseUrl"] ?? "http://localhost:8380"}/accept-invitation?token={Uri.EscapeDataString(rawToken)}";
        var emailSent = false;
        if (emailDelivery.IsConfigured)
        {
            emailSent = await emailDelivery.SendAsync(new EmailDeliveryRequest(
                invitation.Email,
                $"Invitation to join {tenant?.Name ?? "School ERP"}",
                $"<p>You have been invited to join {tenant?.Name ?? "School ERP"}.</p><p><a href=\"{inviteUrl}\">Accept invitation</a></p><p>This link expires in 7 days.</p>",
                $"Accept invitation: {inviteUrl}\nThis link expires in 7 days."), ct);
        }

        return Ok(new
        {
            invitation.Id,
            invitation.Email,
            invitation.ExpiresAt,
            emailSent,
            note = emailSent
                ? "Invitation email sent."
                : "Email provider is not configured. Configure the Email SMTP settings; invitation URLs are never exposed by the API."
        });
    }

    [HttpGet("invitations")]
    [Authorize(Roles = RoleNames.Leadership)]
    public async Task<IActionResult> GetInvitations(CancellationToken ct)
    {
        var invitations = await db.UserInvitations
            .Where(i => i.TenantId == TenantId && !i.IsDeleted)
            .OrderByDescending(i => i.CreatedAt)
            .Select(i => new
            {
                i.Id, i.Email, i.FirstName, i.LastName, i.RoleName,
                i.SchoolId, i.CampusId, i.ExpiresAt, i.AcceptedAt,
                i.InvitedBy, i.CreatedAt,
                status = i.AcceptedAt != null ? "Accepted" : i.ExpiresAt < DateTime.UtcNow ? "Expired" : "Pending"
            })
            .ToListAsync(ct);
        return Ok(invitations);
    }

    [HttpPost("invitations/{id:guid}/resend")]
    [Authorize(Roles = RoleNames.Leadership)]
    public async Task<IActionResult> ResendInvitation(Guid id, CancellationToken ct)
    {
        var inv = await db.UserInvitations.FirstOrDefaultAsync(i => i.Id == id && i.TenantId == TenantId && !i.IsDeleted, ct);
        if (inv is null) return NotFound();
        if (inv.AcceptedAt != null) return BadRequest(new { error = "Invitation already accepted." });

        var rawToken = Convert.ToBase64String(RandomNumberGenerator.GetBytes(32));
        inv.TokenHash = Convert.ToBase64String(
            System.Security.Cryptography.SHA256.HashData(System.Text.Encoding.UTF8.GetBytes(rawToken)));
        inv.ExpiresAt = DateTime.UtcNow.AddDays(7);
        await db.SaveChangesAsync(ct);

        var inviteUrl = $"{config["App:BaseUrl"] ?? "http://localhost:8380"}/accept-invitation?token={Uri.EscapeDataString(rawToken)}";
        var emailSent = false;
        if (emailDelivery.IsConfigured)
        {
            emailSent = await emailDelivery.SendAsync(new EmailDeliveryRequest(
                inv.Email,
                "School ERP invitation",
                $"<p>Your invitation is ready.</p><p><a href=\"{inviteUrl}\">Accept invitation</a></p>",
                $"Accept invitation: {inviteUrl}"), ct);
        }
        return Ok(new
        {
            inv.Email,
            inv.ExpiresAt,
            emailSent,
            note = emailSent
                ? "Invitation email sent."
                : "Email provider is not configured. Configure the Email SMTP settings; invitation URLs are never exposed by the API."
        });
    }

    // ── Accept Invitation (public) ───────────────────────────────────────────

    [HttpPost("invitations/accept")]
    [AllowAnonymous]
    public async Task<IActionResult> AcceptInvitation([FromBody] AcceptInvitationRequest req, CancellationToken ct)
    {
        if (string.IsNullOrWhiteSpace(req.Token) || string.IsNullOrWhiteSpace(req.Password))
            return BadRequest(new { error = "Token and password are required." });
        if (req.Password.Length < 8)
            return BadRequest(new { error = "Password must be at least 8 characters." });

        var tokenHash = Convert.ToBase64String(
            System.Security.Cryptography.SHA256.HashData(System.Text.Encoding.UTF8.GetBytes(req.Token)));

        var inv = await db.UserInvitations
            .FirstOrDefaultAsync(i => i.TokenHash == tokenHash && !i.IsDeleted, ct);

        if (inv is null) return BadRequest(new { error = "Invalid or expired invitation token." });
        if (inv.AcceptedAt != null) return BadRequest(new { error = "This invitation has already been used." });
        if (inv.ExpiresAt < DateTime.UtcNow) return BadRequest(new { error = "This invitation has expired." });

        if (await db.Users.AnyAsync(u => u.TenantId == inv.TenantId && u.Email == inv.Email, ct))
            return Conflict(new { error = "A user with this email already exists." });

        var role = await db.Roles.FirstOrDefaultAsync(r => r.Name == inv.RoleName, ct);
        if (role is null) return BadRequest(new { error = "The role assigned to this invitation no longer exists." });

        var user = new User
        {
            TenantId = inv.TenantId,
            Email = inv.Email,
            FirstName = inv.FirstName,
            LastName = inv.LastName,
            PasswordHash = BCrypt.Net.BCrypt.HashPassword(req.Password),
            IsActive = true
        };
        user.UserRoles.Add(new UserRole
        {
            UserId = user.Id, RoleId = role.Id,
            SchoolId = inv.SchoolId, CampusId = inv.CampusId,
            GrantedBy = "invitation"
        });
        db.Users.Add(user);

        inv.AcceptedAt = DateTime.UtcNow;
        inv.AcceptedByUserId = user.Id;
        await db.SaveChangesAsync(ct);

        return Ok(new { message = "Account created successfully. You can now log in.", userId = user.Id });
    }

    // ── Password Reset ───────────────────────────────────────────────────────

    [HttpPost("password/forgot")]
    [AllowAnonymous]
    public async Task<IActionResult> ForgotPassword([FromBody] ForgotPasswordRequest req, CancellationToken ct)
    {
        if (string.IsNullOrWhiteSpace(req.Email))
            return BadRequest(new { error = "Email is required." });

        Guid tenantId;
        if (!string.IsNullOrWhiteSpace(req.SchoolCode))
        {
            var tenant = await db.Tenants.FirstOrDefaultAsync(t => t.Slug == req.SchoolCode.Trim().ToLowerInvariant() && t.IsActive, ct);
            if (tenant is null) return BadRequest(new { error = "School code not found." });
            tenantId = tenant.Id;
        }
        else return BadRequest(new { error = "School code is required." });

        var user = await db.Users.FirstOrDefaultAsync(u =>
            u.TenantId == tenantId && u.Email == req.Email.Trim().ToLowerInvariant() && u.IsActive && !u.IsDeleted, ct);

        // Always return success to prevent email enumeration
        if (user is null)
            return Ok(new { message = "If that email exists, a reset link has been sent." });

        // Expire existing tokens
        var existing = await db.PasswordResetTokens
            .Where(t => t.UserId == user.Id && t.UsedAt == null && !t.IsDeleted)
            .ToListAsync(ct);
        foreach (var t in existing) t.IsDeleted = true;

        var rawToken = Convert.ToBase64String(RandomNumberGenerator.GetBytes(32));
        var tokenHash = Convert.ToBase64String(
            System.Security.Cryptography.SHA256.HashData(System.Text.Encoding.UTF8.GetBytes(rawToken)));

        db.PasswordResetTokens.Add(new PasswordResetToken
        {
            TenantId = tenantId,
            UserId = user.Id,
            TokenHash = tokenHash,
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
                "Reset your School ERP password",
                $"<p>A password reset was requested.</p><p><a href=\"{resetUrl}\">Reset password</a></p><p>This link expires in 2 hours.</p>",
                $"Reset password: {resetUrl}\nThis link expires in 2 hours."), ct);
        }

        return Ok(new
        {
            message = "If that email exists, a reset link has been sent.",
            emailSent,
            note = emailSent
                ? "Reset email sent."
                : "Email provider is not configured. Configure the Email SMTP settings; reset URLs are never exposed by the API."
        });
    }

    [HttpPost("password/reset")]
    [AllowAnonymous]
    public async Task<IActionResult> ResetPassword([FromBody] ResetPasswordRequest req, CancellationToken ct)
    {
        if (string.IsNullOrWhiteSpace(req.Token) || string.IsNullOrWhiteSpace(req.NewPassword))
            return BadRequest(new { error = "Token and new password are required." });
        if (req.NewPassword.Length < 8)
            return BadRequest(new { error = "Password must be at least 8 characters." });

        var tokenHash = Convert.ToBase64String(
            System.Security.Cryptography.SHA256.HashData(System.Text.Encoding.UTF8.GetBytes(req.Token)));

        var resetToken = await db.PasswordResetTokens
            .Include(t => t.User)
            .FirstOrDefaultAsync(t => t.TokenHash == tokenHash && !t.IsDeleted, ct);

        if (resetToken is null || resetToken.UsedAt != null)
            return BadRequest(new { error = "Invalid or already-used reset token." });
        if (resetToken.ExpiresAt < DateTime.UtcNow)
            return BadRequest(new { error = "This reset link has expired. Please request a new one." });

        resetToken.User!.PasswordHash = BCrypt.Net.BCrypt.HashPassword(req.NewPassword);
        resetToken.UsedAt = DateTime.UtcNow;
        await db.SaveChangesAsync(ct);

        return Ok(new { message = "Password reset successfully. You can now log in." });
    }

    [HttpPost("password/change")]
    public async Task<IActionResult> ChangePassword([FromBody] ChangePasswordRequest req, CancellationToken ct)
    {
        if (req.NewPassword.Length < 8)
            return BadRequest(new { error = "New password must be at least 8 characters." });

        var userId = Guid.Parse(User.FindFirstValue(System.IdentityModel.Tokens.Jwt.JwtRegisteredClaimNames.Sub)!);
        var user = await db.Users.FirstOrDefaultAsync(u => u.Id == userId && !u.IsDeleted, ct);
        if (user is null) return NotFound();

        if (!BCrypt.Net.BCrypt.Verify(req.CurrentPassword, user.PasswordHash))
            return BadRequest(new { error = "Current password is incorrect." });

        user.PasswordHash = BCrypt.Net.BCrypt.HashPassword(req.NewPassword);
        await db.SaveChangesAsync(ct);
        return Ok(new { message = "Password changed successfully." });
    }

    // ── Roles list ───────────────────────────────────────────────────────────

    [HttpGet("roles")]
    [Authorize(Roles = RoleNames.Leadership)]
    public async Task<IActionResult> GetRoles(CancellationToken ct)
    {
        var roles = await db.Roles.OrderBy(r => r.Name)
            .Select(r => new { r.Id, r.Name, r.Description })
            .ToListAsync(ct);
        return Ok(roles);
    }

}
