using System.IdentityModel.Tokens.Jwt;
using System.Security.Claims;
using System.Security.Cryptography;
using System.Text;
using System.Text.RegularExpressions;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Configuration;
using Microsoft.IdentityModel.Tokens;
using SchoolERP.Application.Interfaces;
using SchoolERP.Domain.Entities;
using SchoolERP.Infrastructure.Data;

namespace SchoolERP.Infrastructure.Services;

public sealed class PlatformRuleException(int statusCode, string message) : Exception(message)
{
    public int StatusCode { get; } = statusCode;
}

public readonly record struct PlatformActor(string Email, string? IpAddress, Guid? AdminId);

public class PlatformAdministrationService(
    AppDbContext db,
    IConfiguration config,
    IEmailDeliveryService emailDelivery)
{
    private static readonly string[] AdministratorRoles =
    [
        "OrganizationAdmin", "SchoolAdmin", "CampusAdmin", "PlatformSuperAdmin",
        "HRManager", "Accountant", "AdmissionOfficer", "FrontOffice",
        "AttendanceOfficer", "TransportManager", "PayrollOfficer"
    ];

    public async Task<object?> LoginAsync(string email, string password, string? ip, CancellationToken ct)
    {
        if (string.IsNullOrWhiteSpace(email) || string.IsNullOrWhiteSpace(password))
            throw new PlatformRuleException(400, "Email and password are required.");

        var normalized = email.Trim().ToLowerInvariant();
        var admin = await db.PlatformAdmins
            .FirstOrDefaultAsync(a => a.Email == normalized && a.IsActive && !a.IsDeleted, ct);

        if (admin is null || !BCrypt.Net.BCrypt.Verify(password, admin.PasswordHash))
        {
            db.PlatformAuditLogs.Add(new PlatformAuditLog
            {
                Actor = "anonymous",
                Action = "platform.login.failed",
                EntityType = "PlatformAdmin",
                Details = "Invalid credentials",
                IpAddress = ip,
                OccurredAt = DateTime.UtcNow
            });
            await db.SaveChangesAsync(ct);
            return null;
        }

        admin.LastLoginAt = DateTime.UtcNow;
        db.PlatformAuditLogs.Add(new PlatformAuditLog
        {
            Actor = admin.Email,
            Action = "platform.login.succeeded",
            EntityType = "PlatformAdmin",
            EntityId = admin.Id.ToString(),
            IpAddress = ip,
            OccurredAt = DateTime.UtcNow
        });
        await db.SaveChangesAsync(ct);

        return new
        {
            accessToken = GeneratePlatformToken(admin),
            tokenType = "Bearer",
            expiresIn = 3600,
            admin = new { admin.Id, admin.Email, admin.FirstName, admin.LastName }
        };
    }

    public async Task<object> GetDashboardAsync(CancellationToken ct)
    {
        var now = DateTime.UtcNow;
        var monthStart = new DateTime(now.Year, now.Month, 1, 0, 0, 0, DateTimeKind.Utc).AddMonths(-5);
        var created = await db.Tenants.AsNoTracking()
            .Where(t => t.CreatedAt >= monthStart)
            .Select(t => t.CreatedAt)
            .ToListAsync(ct);

        var growth = new List<object>();
        for (var i = 5; i >= 0; i--)
        {
            var month = new DateTime(now.Year, now.Month, 1, 0, 0, 0, DateTimeKind.Utc).AddMonths(-i);
            var next = month.AddMonths(1);
            growth.Add(new
            {
                month = month.ToString("yyyy-MM"),
                label = month.ToString("MMM yyyy"),
                count = created.Count(d => d >= month && d < next)
            });
        }

        var since = now.AddDays(-30);
        var recentActivity = await db.PlatformAuditLogs.AsNoTracking()
            .OrderByDescending(a => a.OccurredAt)
            .Take(8)
            .Select(a => new { a.Id, a.Actor, a.Action, a.EntityType, a.EntityId, a.OccurredAt })
            .ToListAsync(ct);

        var recentOrganizations = await db.Tenants.AsNoTracking()
            .OrderByDescending(t => t.CreatedAt)
            .Take(6)
            .Select(t => new { t.Id, t.Name, t.Slug, t.Code, t.IsActive, t.CreatedAt })
            .ToListAsync(ct);

        var active = await db.Tenants.CountAsync(t => t.IsActive, ct);
        var suspended = await db.Tenants.CountAsync(t => !t.IsActive, ct);

        return new
        {
            totalOrganizations = active + suspended,
            activeOrganizations = active,
            suspendedOrganizations = suspended,
            totalSchools = await db.Schools.CountAsync(s => !s.IsDeleted, ct),
            totalCampuses = await db.Campuses.CountAsync(c => !c.IsDeleted, ct),
            totalOrganizationAdministrators = await db.Users.CountAsync(u =>
                !u.IsDeleted && u.UserRoles.Any(r => !r.IsDeleted && r.Role!.Name == "OrganizationAdmin"), ct),
            totalRegisteredUsers = await db.Users.CountAsync(u => !u.IsDeleted, ct),
            recentOrganizations,
            growth,
            activation = new
            {
                active,
                suspended,
                activatedLast30Days = await db.PlatformAuditLogs.CountAsync(a => a.Action == "platform.organization.activated" && a.OccurredAt >= since, ct),
                suspendedLast30Days = await db.PlatformAuditLogs.CountAsync(a => a.Action == "platform.organization.suspended" && a.OccurredAt >= since, ct)
            },
            recentActivity
        };
    }

    public async Task<object> ListOrganizationsAsync(string? search, string? status, int page, int pageSize, CancellationToken ct)
    {
        page = page < 1 ? 1 : page;
        pageSize = pageSize is < 1 or > 100 ? 20 : pageSize;
        var query = db.Tenants.AsNoTracking().AsQueryable();
        if (!string.IsNullOrWhiteSpace(search))
        {
            var term = search.Trim().ToLowerInvariant();
            query = query.Where(t => t.Name.ToLower().Contains(term) || t.Slug.ToLower().Contains(term) || t.Code.ToLower().Contains(term));
        }
        if (string.Equals(status, "active", StringComparison.OrdinalIgnoreCase))
            query = query.Where(t => t.IsActive);
        else if (string.Equals(status, "suspended", StringComparison.OrdinalIgnoreCase))
            query = query.Where(t => !t.IsActive);

        var total = await query.CountAsync(ct);
        var items = await query
            .OrderByDescending(t => t.CreatedAt)
            .Skip((page - 1) * pageSize)
            .Take(pageSize)
            .Select(t => new
            {
                t.Id, t.Name, t.Slug, t.Code, t.IsActive, t.CreatedAt,
                schoolCount = db.Schools.Count(s => s.TenantId == t.Id && !s.IsDeleted),
                campusCount = db.Campuses.Count(c => c.TenantId == t.Id && !c.IsDeleted),
                userCount = db.Users.Count(u => u.TenantId == t.Id && !u.IsDeleted),
                subscriptionStatus = db.OrganizationSubscriptions
                    .Where(s => s.TenantId == t.Id && s.IsCurrent && !s.IsDeleted)
                    .Select(s => s.Status)
                    .FirstOrDefault()
            })
            .ToListAsync(ct);
        return new { items, total, page, pageSize };
    }

    public async Task<object> GetOrganizationAsync(Guid id, CancellationToken ct)
    {
        var tenant = await db.Tenants.AsNoTracking().FirstOrDefaultAsync(t => t.Id == id, ct)
            ?? throw new PlatformRuleException(404, "Organization not found.");

        var schools = await db.Schools.AsNoTracking()
            .Where(s => s.TenantId == id && !s.IsDeleted)
            .OrderBy(s => s.Name)
            .Select(s => new
            {
                s.Id, s.Name, s.LogoUrl, s.PrimaryColor, s.TimeZone, s.Locale, s.Currency,
                campusCount = db.Campuses.Count(c => c.SchoolId == s.Id && !c.IsDeleted),
                studentCount = db.Students.Count(st => st.SchoolId == s.Id && !st.IsDeleted)
            })
            .ToListAsync(ct);

        var admins = await ProjectAdministrators(id).ToListAsync(ct);
        var invitations = await ProjectInvitations(id).ToListAsync(ct);
        var usage = await UsageAsync(id, ct);
        var subscription = await CurrentSubscriptionAsync(id, ct);

        return new
        {
            tenant.Id, tenant.Name, tenant.Slug, tenant.Code, tenant.IsActive, tenant.CreatedAt,
            schools, admins, invitations, usage, subscription
        };
    }

    public async Task<object> CreateOrganizationAsync(
        string organizationName, string? slug, string? organizationCode,
        string schoolName, string? primaryColor, string? timeZone, string? locale, string? currency,
        string adminEmail, string adminFirstName, string adminLastName,
        PlatformActor actor, CancellationToken ct)
    {
        if (string.IsNullOrWhiteSpace(organizationName))
            throw new PlatformRuleException(400, "Organization name is required.");
        if (string.IsNullOrWhiteSpace(schoolName))
            throw new PlatformRuleException(400, "Initial school name is required.");
        if (string.IsNullOrWhiteSpace(adminEmail))
            throw new PlatformRuleException(400, "Admin email is required.");

        var name = organizationName.Trim();
        var suppliedSlug = !string.IsNullOrWhiteSpace(slug);
        var desiredSlug = suppliedSlug ? Slugify(slug!) : Slugify(name);
        if (suppliedSlug && await db.Tenants.AnyAsync(t => t.Slug == desiredSlug, ct))
            throw new PlatformRuleException(409, "A tenant with this slug already exists.");
        var uniqueSlug = suppliedSlug ? desiredSlug : await UniqueSlugAsync(desiredSlug, ct);
        var code = string.IsNullOrWhiteSpace(organizationCode)
            ? await UniqueCodeAsync(name, ct)
            : organizationCode.Trim().ToUpperInvariant();

        if (await db.Tenants.AnyAsync(t => t.Code == code, ct))
            throw new PlatformRuleException(409, "A tenant with this organization code already exists.");

        var tenantId = Guid.NewGuid();
        var schoolId = Guid.NewGuid();
        var campusId = Guid.NewGuid();
        var email = adminEmail.Trim().ToLowerInvariant();

        var tenant = new Tenant { Id = tenantId, Name = name, Slug = uniqueSlug, Code = code, IsActive = true, CreatedBy = actor.Email };
        var school = new School
        {
            Id = schoolId, TenantId = tenantId, Name = schoolName.Trim(),
            PrimaryColor = primaryColor,
            TimeZone = string.IsNullOrWhiteSpace(timeZone) ? "Asia/Kolkata" : timeZone.Trim(),
            DefaultLanguage = "en",
            Locale = string.IsNullOrWhiteSpace(locale) ? "en-IN" : locale.Trim(),
            Currency = string.IsNullOrWhiteSpace(currency) ? "INR" : currency.Trim().ToUpperInvariant(),
            CreatedBy = actor.Email
        };
        var campus = new Campus
        {
            Id = campusId, TenantId = tenantId, SchoolId = schoolId,
            Name = "Main Campus", IsActive = true, CreatedBy = actor.Email
        };
        var year = DateTime.UtcNow.Year;
        var academicYear = new AcademicYear
        {
            TenantId = tenantId, SchoolId = schoolId,
            Name = $"{year}-{year + 1}",
            StartDate = new DateOnly(year, 6, 1),
            EndDate = new DateOnly(year + 1, 3, 31),
            IsCurrent = true,
            CreatedBy = actor.Email
        };

        var adminRole = await db.Roles.FirstOrDefaultAsync(r => r.Name == "OrganizationAdmin", ct);
        if (adminRole is null)
        {
            adminRole = new Role { Name = "OrganizationAdmin", Description = "Organization-wide school and campus administrator" };
            db.Roles.Add(adminRole);
        }

        var rawToken = NewToken();
        var invitation = new UserInvitation
        {
            TenantId = tenantId,
            Email = email,
            FirstName = adminFirstName.Trim(),
            LastName = adminLastName.Trim(),
            RoleName = "OrganizationAdmin",
            TokenHash = HashToken(rawToken),
            ExpiresAt = DateTime.UtcNow.AddDays(await InvitationDaysAsync(ct)),
            InvitedBy = actor.Email
        };

        var plan = await db.SubscriptionPlans.FirstOrDefaultAsync(p => p.Code == "starter" && p.IsActive, ct)
            ?? await db.SubscriptionPlans.Where(p => p.IsActive).OrderBy(p => p.Name).FirstOrDefaultAsync(ct);
        OrganizationSubscription? subscription = null;
        if (plan is not null)
        {
            subscription = new OrganizationSubscription
            {
                TenantId = tenantId,
                PlanId = plan.Id,
                Status = "Active",
                StartsAt = DateTime.UtcNow,
                ExpiresAt = DateTime.UtcNow.AddYears(1),
                IsCurrent = true,
                Notes = "Administrative assignment. No payment was collected or recorded.",
                AssignedBy = actor.Email
            };
        }

        await using var tx = await BeginAsync(ct);
        try
        {
            db.Tenants.Add(tenant);
            db.Schools.Add(school);
            db.Campuses.Add(campus);
            db.AcademicYears.Add(academicYear);
            db.UserInvitations.Add(invitation);
            if (subscription is not null) db.OrganizationSubscriptions.Add(subscription);
            Audit(actor, "platform.organization.created", "Tenant", tenantId.ToString(), name, tenantId);
            await db.SaveChangesAsync(ct);
            await CommitAsync(tx, ct);
        }
        catch
        {
            await RollbackAsync(tx, ct);
            throw;
        }

        var inviteUrl = InviteUrl(rawToken);
        var emailSent = await TrySendAsync(email,
            $"Organization administrator invitation - {tenant.Name}",
            $"<p>You have been invited as the organization administrator for {tenant.Name}.</p><p><a href=\"{inviteUrl}\">Accept invitation</a></p>",
            $"Accept invitation: {inviteUrl}", ct);

        return new
        {
            id = tenant.Id,
            tenant.Name,
            tenant.Slug,
            tenant.Code,
            schoolId = school.Id,
            campusId = campus.Id,
            invitationId = invitation.Id,
            adminEmail = invitation.Email,
            expiresAt = invitation.ExpiresAt,
            inviteUrl,
            emailSent,
            paymentProcessing = false,
            note = emailSent
                ? "Invitation email sent. The invitation link is also returned to the signed-in platform administrator."
                : "Email is not configured. The invitation link is returned only to the signed-in platform administrator. No password was created."
        };
    }

    public async Task<object> UpdateOrganizationAsync(Guid id, string name, bool isActive, PlatformActor actor, CancellationToken ct)
    {
        if (string.IsNullOrWhiteSpace(name))
            throw new PlatformRuleException(400, "Organization name is required.");
        var tenant = await db.Tenants.FirstOrDefaultAsync(t => t.Id == id, ct)
            ?? throw new PlatformRuleException(404, "Organization not found.");
        var wasActive = tenant.IsActive;
        tenant.Name = name.Trim();
        tenant.IsActive = isActive;
        tenant.UpdatedBy = actor.Email;
        var action = wasActive == isActive
            ? "platform.organization.updated"
            : isActive ? "platform.organization.activated" : "platform.organization.suspended";
        Audit(actor, action, "Tenant", tenant.Id.ToString(), tenant.Name, tenant.Id);
        await db.SaveChangesAsync(ct);
        return new { tenant.Id, tenant.Name, tenant.Slug, tenant.Code, tenant.IsActive };
    }

    public async Task<object> SetOrganizationActiveAsync(Guid id, bool active, PlatformActor actor, CancellationToken ct)
    {
        var tenant = await db.Tenants.FirstOrDefaultAsync(t => t.Id == id, ct)
            ?? throw new PlatformRuleException(404, "Organization not found.");
        tenant.IsActive = active;
        tenant.UpdatedBy = actor.Email;
        Audit(actor, active ? "platform.organization.activated" : "platform.organization.suspended", "Tenant", tenant.Id.ToString(), tenant.Name, tenant.Id);
        await db.SaveChangesAsync(ct);
        return new { message = active ? "Organization activated." : "Organization suspended.", tenant.Id, tenant.IsActive };
    }

    public async Task<object> GetUsageAsync(Guid id, CancellationToken ct)
    {
        if (!await db.Tenants.AnyAsync(t => t.Id == id, ct))
            throw new PlatformRuleException(404, "Organization not found.");
        return new { usage = await UsageAsync(id, ct), subscription = await CurrentSubscriptionAsync(id, ct) };
    }

    public async Task<object> CreateSchoolAsync(Guid organizationId, string name, string? primaryColor, string? timeZone, string? locale, string? currency, PlatformActor actor, CancellationToken ct)
    {
        if (string.IsNullOrWhiteSpace(name))
            throw new PlatformRuleException(400, "School name is required.");
        await EnsureOrganizationAsync(organizationId, ct);
        await EnsureWithinLimitAsync(organizationId, "schools", ct);
        var school = new School
        {
            TenantId = organizationId,
            Name = name.Trim(),
            PrimaryColor = primaryColor,
            TimeZone = string.IsNullOrWhiteSpace(timeZone) ? "Asia/Kolkata" : timeZone,
            DefaultLanguage = "en",
            Locale = string.IsNullOrWhiteSpace(locale) ? "en-IN" : locale,
            Currency = string.IsNullOrWhiteSpace(currency) ? "INR" : currency,
            CreatedBy = actor.Email
        };
        var year = DateTime.UtcNow.Year;
        db.Schools.Add(school);
        db.AcademicYears.Add(new AcademicYear
        {
            TenantId = organizationId, SchoolId = school.Id,
            Name = $"{year}-{year + 1}",
            StartDate = new DateOnly(year, 6, 1),
            EndDate = new DateOnly(year + 1, 3, 31),
            IsCurrent = true
        });
        db.Campuses.Add(new Campus { TenantId = organizationId, SchoolId = school.Id, Name = "Main Campus", IsActive = true, CreatedBy = actor.Email });
        Audit(actor, "platform.school.created", "School", school.Id.ToString(), school.Name, organizationId);
        await db.SaveChangesAsync(ct);
        return new { school.Id, school.Name, school.TenantId, school.TimeZone, school.Locale, school.Currency };
    }

    public async Task<object> UpdateSchoolAsync(Guid organizationId, Guid schoolId, string name, string? primaryColor, string? timeZone, string? locale, string? currency, PlatformActor actor, CancellationToken ct)
    {
        if (string.IsNullOrWhiteSpace(name))
            throw new PlatformRuleException(400, "School name is required.");
        var school = await db.Schools.FirstOrDefaultAsync(s => s.Id == schoolId && s.TenantId == organizationId && !s.IsDeleted, ct)
            ?? throw new PlatformRuleException(404, "School not found in this organization.");
        school.Name = name.Trim();
        if (!string.IsNullOrWhiteSpace(primaryColor)) school.PrimaryColor = primaryColor;
        if (!string.IsNullOrWhiteSpace(timeZone)) school.TimeZone = timeZone;
        if (!string.IsNullOrWhiteSpace(locale)) school.Locale = locale;
        if (!string.IsNullOrWhiteSpace(currency)) school.Currency = currency;
        school.UpdatedBy = actor.Email;
        Audit(actor, "platform.school.updated", "School", school.Id.ToString(), school.Name, organizationId);
        await db.SaveChangesAsync(ct);
        return new { school.Id, school.Name, school.PrimaryColor, school.TimeZone, school.Locale, school.Currency };
    }

    public async Task<object> ListCampusesAsync(Guid? organizationId, string? search, string? status, int page, int pageSize, CancellationToken ct)
    {
        page = page < 1 ? 1 : page;
        pageSize = pageSize is < 1 or > 100 ? 20 : pageSize;
        var query = db.Campuses.AsNoTracking().Where(c => !c.IsDeleted);
        if (organizationId.HasValue) query = query.Where(c => c.TenantId == organizationId.Value);
        if (string.Equals(status, "active", StringComparison.OrdinalIgnoreCase)) query = query.Where(c => c.IsActive);
        else if (string.Equals(status, "suspended", StringComparison.OrdinalIgnoreCase)) query = query.Where(c => !c.IsActive);
        if (!string.IsNullOrWhiteSpace(search))
        {
            var term = search.Trim().ToLowerInvariant();
            query = query.Where(c => c.Name.ToLower().Contains(term));
        }
        var total = await query.CountAsync(ct);
        var rows = await query.OrderBy(c => c.Name).Skip((page - 1) * pageSize).Take(pageSize)
            .Select(c => new { c.Id, c.TenantId, c.SchoolId, c.Name, c.Address, c.IsActive, c.CreatedAt })
            .ToListAsync(ct);
        var schoolIds = rows.Select(r => r.SchoolId).Distinct().ToList();
        var tenantIds = rows.Select(r => r.TenantId).Distinct().ToList();
        var schools = await db.Schools.AsNoTracking().Where(s => schoolIds.Contains(s.Id)).Select(s => new { s.Id, s.Name }).ToListAsync(ct);
        var orgs = await db.Tenants.AsNoTracking().Where(t => tenantIds.Contains(t.Id)).Select(t => new { t.Id, t.Name, t.Code }).ToListAsync(ct);
        var campusIds = rows.Select(r => r.Id).ToList();
        var students = await db.StudentEnrollments.AsNoTracking()
            .Where(e => e.CampusId != null && campusIds.Contains(e.CampusId.Value) && !e.IsDeleted)
            .GroupBy(e => e.CampusId)
            .Select(g => new { CampusId = g.Key, Count = g.Select(x => x.StudentId).Distinct().Count() })
            .ToListAsync(ct);
        var items = rows.Select(c => new
        {
            c.Id, c.TenantId, c.SchoolId, c.Name, c.Address, c.IsActive, c.CreatedAt,
            organizationName = orgs.FirstOrDefault(o => o.Id == c.TenantId)?.Name,
            organizationCode = orgs.FirstOrDefault(o => o.Id == c.TenantId)?.Code,
            schoolName = schools.FirstOrDefault(s => s.Id == c.SchoolId)?.Name,
            studentCount = students.FirstOrDefault(s => s.CampusId == c.Id)?.Count ?? 0
        });
        return new { items, total, page, pageSize };
    }

    public async Task<object> CreateCampusAsync(Guid organizationId, Guid schoolId, string name, string? address, PlatformActor actor, CancellationToken ct)
    {
        if (string.IsNullOrWhiteSpace(name))
            throw new PlatformRuleException(400, "Campus name is required.");
        var school = await db.Schools.FirstOrDefaultAsync(s => s.Id == schoolId && s.TenantId == organizationId && !s.IsDeleted, ct)
            ?? throw new PlatformRuleException(404, "School not found in this organization.");
        await EnsureWithinLimitAsync(organizationId, "campuses", ct);
        var trimmed = name.Trim();
        if (await db.Campuses.AnyAsync(c => c.SchoolId == school.Id && c.Name.ToLower() == trimmed.ToLower(), ct))
            throw new PlatformRuleException(409, "A campus with this name already exists in the school.");
        var campus = new Campus
        {
            TenantId = organizationId, SchoolId = school.Id, Name = trimmed,
            Address = string.IsNullOrWhiteSpace(address) ? null : address.Trim(),
            IsActive = true, CreatedBy = actor.Email
        };
        db.Campuses.Add(campus);
        Audit(actor, "platform.campus.created", "Campus", campus.Id.ToString(), campus.Name, organizationId);
        await db.SaveChangesAsync(ct);
        return new { campus.Id, campus.SchoolId, campus.TenantId, campus.Name, campus.Address, campus.IsActive };
    }

    public async Task<object> UpdateCampusAsync(Guid campusId, string name, string? address, PlatformActor actor, CancellationToken ct)
    {
        if (string.IsNullOrWhiteSpace(name))
            throw new PlatformRuleException(400, "Campus name is required.");
        var campus = await db.Campuses.FirstOrDefaultAsync(c => c.Id == campusId && !c.IsDeleted, ct)
            ?? throw new PlatformRuleException(404, "Campus not found.");
        campus.Name = name.Trim();
        campus.Address = string.IsNullOrWhiteSpace(address) ? null : address.Trim();
        campus.UpdatedBy = actor.Email;
        Audit(actor, "platform.campus.updated", "Campus", campus.Id.ToString(), campus.Name, campus.TenantId);
        await db.SaveChangesAsync(ct);
        return new { campus.Id, campus.TenantId, campus.SchoolId, campus.Name, campus.Address, campus.IsActive };
    }

    public async Task<object> SetCampusActiveAsync(Guid campusId, bool active, PlatformActor actor, CancellationToken ct)
    {
        var campus = await db.Campuses.FirstOrDefaultAsync(c => c.Id == campusId && !c.IsDeleted, ct)
            ?? throw new PlatformRuleException(404, "Campus not found.");
        campus.IsActive = active;
        campus.UpdatedBy = actor.Email;
        Audit(actor, active ? "platform.campus.activated" : "platform.campus.suspended", "Campus", campus.Id.ToString(), campus.Name, campus.TenantId);
        await db.SaveChangesAsync(ct);
        return new { message = active ? "Campus activated." : "Campus suspended.", campus.Id, campus.IsActive };
    }

    public async Task<object> ListAdministratorsAsync(Guid? organizationId, string? search, string? status, CancellationToken ct)
    {
        var users = AdminUsers(organizationId);
        if (!string.IsNullOrWhiteSpace(search))
        {
            var term = search.Trim().ToLowerInvariant();
            users = users.Where(u => u.Email.ToLower().Contains(term) || u.FirstName.ToLower().Contains(term) || u.LastName.ToLower().Contains(term));
        }
        if (string.Equals(status, "active", StringComparison.OrdinalIgnoreCase)) users = users.Where(u => u.IsActive);
        else if (string.Equals(status, "suspended", StringComparison.OrdinalIgnoreCase)) users = users.Where(u => !u.IsActive);
        var administrators = await users.OrderBy(u => u.Email).Select(u => new
        {
            u.Id, u.TenantId, u.Email, u.FirstName, u.LastName, u.IsActive, u.LastLoginAt,
            organizationName = db.Tenants.Where(t => t.Id == u.TenantId).Select(t => t.Name).FirstOrDefault(),
            roles = u.UserRoles.Where(r => !r.IsDeleted && r.Role != null).Select(r => r.Role!.Name)
        }).ToListAsync(ct);
        var invitations = await ProjectInvitations(organizationId).ToListAsync(ct);
        return new { administrators, invitations };
    }

    public async Task<object> InviteAdministratorAsync(
        Guid organizationId, string email, string firstName, string lastName, string roleName,
        Guid? schoolId, Guid? campusId, int? expiresInDays, PlatformActor actor, CancellationToken ct)
    {
        if (string.IsNullOrWhiteSpace(email) || string.IsNullOrWhiteSpace(roleName))
            throw new PlatformRuleException(400, "Email and role are required.");
        if (!AdministratorRoles.Contains(roleName))
            throw new PlatformRuleException(400, "That role cannot be invited from the platform portal.");
        await EnsureOrganizationAsync(organizationId, ct);
        var role = await db.Roles.FirstOrDefaultAsync(r => r.Name == roleName, ct)
            ?? throw new PlatformRuleException(400, $"Role '{roleName}' is not configured.");

        if (roleName == "OrganizationAdmin")
        {
            schoolId = null;
            campusId = null;
        }
        else if (schoolId.HasValue)
        {
            var schoolOk = await db.Schools.AnyAsync(s => s.Id == schoolId && s.TenantId == organizationId && !s.IsDeleted, ct);
            if (!schoolOk) throw new PlatformRuleException(400, "School does not belong to this organization.");
        }
        if (campusId.HasValue)
        {
            var campusOk = await db.Campuses.AnyAsync(c => c.Id == campusId && c.TenantId == organizationId && !c.IsDeleted, ct);
            if (!campusOk) throw new PlatformRuleException(400, "Campus does not belong to this organization.");
        }

        await EnsureWithinLimitAsync(organizationId, "users", ct);
        var normalized = email.Trim().ToLowerInvariant();
        var pending = await db.UserInvitations
            .Where(i => i.TenantId == organizationId && i.Email == normalized && i.AcceptedAt == null && !i.IsDeleted)
            .ToListAsync(ct);
        foreach (var old in pending) old.IsDeleted = true;

        var days = expiresInDays is >= 1 and <= 30 ? expiresInDays.Value : await InvitationDaysAsync(ct);
        var raw = NewToken();
        var invitation = new UserInvitation
        {
            TenantId = organizationId,
            Email = normalized,
            FirstName = firstName.Trim(),
            LastName = lastName.Trim(),
            RoleName = role.Name,
            SchoolId = schoolId,
            CampusId = campusId,
            TokenHash = HashToken(raw),
            ExpiresAt = DateTime.UtcNow.AddDays(days),
            InvitedBy = actor.Email
        };
        db.UserInvitations.Add(invitation);
        Audit(actor, "platform.invitation.created", "UserInvitation", invitation.Id.ToString(), normalized, organizationId);
        await db.SaveChangesAsync(ct);

        var org = await db.Tenants.AsNoTracking().FirstAsync(t => t.Id == organizationId, ct);
        var inviteUrl = InviteUrl(raw);
        var emailSent = await TrySendAsync(normalized,
            $"Invitation to join {org.Name}",
            $"<p>You have been invited to {org.Name} as {role.Name}.</p><p><a href=\"{inviteUrl}\">Accept invitation</a></p>",
            $"Accept invitation: {inviteUrl}", ct);
        return new
        {
            invitation.Id, invitation.Email, invitation.RoleName, invitation.ExpiresAt, inviteUrl, emailSent,
            note = "Invitation link returned to the signed-in platform administrator. The token is stored only as a hash."
        };
    }

    public async Task<object> ResendInvitationAsync(Guid organizationId, Guid invitationId, PlatformActor actor, CancellationToken ct)
    {
        var inv = await db.UserInvitations.FirstOrDefaultAsync(i => i.Id == invitationId && i.TenantId == organizationId && !i.IsDeleted, ct)
            ?? throw new PlatformRuleException(404, "Invitation not found in this organization.");
        if (inv.AcceptedAt != null) throw new PlatformRuleException(400, "Invitation already accepted.");
        var raw = NewToken();
        inv.TokenHash = HashToken(raw);
        inv.ExpiresAt = DateTime.UtcNow.AddDays(await InvitationDaysAsync(ct));
        inv.UpdatedBy = actor.Email;
        Audit(actor, "platform.invitation.resent", "UserInvitation", inv.Id.ToString(), inv.Email, organizationId);
        await db.SaveChangesAsync(ct);
        var inviteUrl = InviteUrl(raw);
        var emailSent = await TrySendAsync(inv.Email, "School ERP invitation",
            $"<p>Your invitation is ready.</p><p><a href=\"{inviteUrl}\">Accept invitation</a></p>",
            $"Accept invitation: {inviteUrl}", ct);
        return new { inv.Id, inv.Email, inv.ExpiresAt, inviteUrl, emailSent };
    }

    public async Task<object> SetAdministratorActiveAsync(Guid organizationId, Guid userId, bool active, PlatformActor actor, CancellationToken ct)
    {
        var user = await db.Users.Include(u => u.UserRoles).ThenInclude(r => r.Role)
            .FirstOrDefaultAsync(u => u.Id == userId && u.TenantId == organizationId && !u.IsDeleted, ct)
            ?? throw new PlatformRuleException(404, "Administrator not found in this organization.");
        if (!user.UserRoles.Any(r => !r.IsDeleted && r.Role != null && AdministratorRoles.Contains(r.Role.Name)))
            throw new PlatformRuleException(403, "Platform administration can change organization administrators only, not school operational records.");
        user.IsActive = active;
        user.UpdatedBy = actor.Email;
        Audit(actor, active ? "platform.administrator.activated" : "platform.administrator.suspended", "User", user.Id.ToString(), user.Email, organizationId);
        await db.SaveChangesAsync(ct);
        return new { user.Id, user.Email, user.IsActive };
    }

    public async Task<object> GetAdministratorActivityAsync(Guid organizationId, Guid userId, CancellationToken ct)
    {
        var user = await db.Users.AsNoTracking().FirstOrDefaultAsync(u => u.Id == userId && u.TenantId == organizationId && !u.IsDeleted, ct)
            ?? throw new PlatformRuleException(404, "Administrator not found in this organization.");
        var items = await db.AuditEvents.AsNoTracking()
            .Where(a => a.TenantId == organizationId && a.Actor == user.Email)
            .OrderByDescending(a => a.OccurredAt)
            .Take(30)
            .Select(a => new { a.Id, a.Action, a.EntityType, a.EntityId, a.OccurredAt, a.IpAddress })
            .ToListAsync(ct);
        return new { user.Id, user.Email, items };
    }

    public async Task<object> RequestAdministratorResetAsync(Guid organizationId, string adminEmail, PlatformActor actor, CancellationToken ct)
    {
        var email = adminEmail.Trim().ToLowerInvariant();
        var user = await db.Users.FirstOrDefaultAsync(u => u.TenantId == organizationId && u.Email == email && !u.IsDeleted, ct)
            ?? throw new PlatformRuleException(404, "Admin user not found in this organization.");
        var existing = await db.PasswordResetTokens.Where(t => t.UserId == user.Id && t.UsedAt == null && !t.IsDeleted).ToListAsync(ct);
        foreach (var token in existing) token.IsDeleted = true;
        var raw = NewToken();
        var hours = await ResetHoursAsync(ct);
        db.PasswordResetTokens.Add(new PasswordResetToken
        {
            TenantId = organizationId,
            UserId = user.Id,
            TokenHash = HashToken(raw),
            ExpiresAt = DateTime.UtcNow.AddHours(hours),
            IpAddress = actor.IpAddress
        });
        Audit(actor, "platform.administrator.reset_requested", "User", user.Id.ToString(), user.Email, organizationId);
        await db.SaveChangesAsync(ct);
        var resetUrl = $"{BaseUrl()}/reset-password?token={Uri.EscapeDataString(raw)}";
        var emailSent = await TrySendAsync(user.Email, "School ERP administrator password reset",
            $"<p>A password reset was requested for your organization administrator account.</p><p><a href=\"{resetUrl}\">Reset password</a></p>",
            $"Reset password: {resetUrl}", ct);
        return new
        {
            message = "A secure administrator reset link was created.",
            emailSent,
            note = emailSent
                ? "Reset email sent. The reset URL is not returned by the API."
                : "Email is not configured, so the reset link could not be delivered. Reset URLs are not returned by the API."
        };
    }

    public async Task<object> ListPlatformAdminsAsync(CancellationToken ct) =>
        await db.PlatformAdmins.AsNoTracking().OrderBy(a => a.Email)
            .Select(a => new { a.Id, a.Email, a.FirstName, a.LastName, a.IsActive, a.LastLoginAt, a.CreatedAt })
            .ToListAsync(ct);

    public async Task<object> CreatePlatformAdminAsync(string email, string firstName, string lastName, string password, PlatformActor actor, CancellationToken ct)
    {
        if (string.IsNullOrWhiteSpace(email) || string.IsNullOrWhiteSpace(password))
            throw new PlatformRuleException(400, "Email and password are required.");
        if (password.Length < 8)
            throw new PlatformRuleException(400, "Password must be at least 8 characters.");
        var normalized = email.Trim().ToLowerInvariant();
        if (await db.PlatformAdmins.AnyAsync(a => a.Email == normalized, ct))
            throw new PlatformRuleException(409, "A platform admin with this email already exists.");
        var admin = new PlatformAdmin
        {
            Email = normalized,
            FirstName = firstName.Trim(),
            LastName = lastName.Trim(),
            PasswordHash = BCrypt.Net.BCrypt.HashPassword(password),
            IsActive = true,
            CreatedBy = actor.Email
        };
        db.PlatformAdmins.Add(admin);
        Audit(actor, "platform.admin.created", "PlatformAdmin", admin.Id.ToString(), admin.Email);
        await db.SaveChangesAsync(ct);
        return new { admin.Id, admin.Email, admin.FirstName, admin.LastName };
    }

    public async Task<object> SetPlatformAdminActiveAsync(Guid adminId, bool active, PlatformActor actor, CancellationToken ct)
    {
        var admin = await db.PlatformAdmins.FirstOrDefaultAsync(a => a.Id == adminId, ct)
            ?? throw new PlatformRuleException(404, "Platform administrator not found.");
        if (!active)
        {
            if (actor.AdminId == admin.Id)
                throw new PlatformRuleException(400, "You cannot suspend your own platform account.");
            var otherActive = await db.PlatformAdmins.CountAsync(a => a.IsActive && a.Id != admin.Id, ct);
            if (otherActive == 0)
                throw new PlatformRuleException(400, "At least one active platform administrator is required.");
        }
        admin.IsActive = active;
        admin.UpdatedBy = actor.Email;
        Audit(actor, active ? "platform.admin.activated" : "platform.admin.suspended", "PlatformAdmin", admin.Id.ToString(), admin.Email);
        await db.SaveChangesAsync(ct);
        return new { admin.Id, admin.Email, admin.IsActive };
    }

    public async Task<object> ListPlansAsync(CancellationToken ct) =>
        await db.SubscriptionPlans.AsNoTracking().OrderBy(p => p.Name)
            .Select(p => new { p.Id, p.Code, p.Name, p.Description, p.MaxStudents, p.MaxUsers, p.MaxSchools, p.MaxCampuses, p.IsActive })
            .ToListAsync(ct);

    public async Task<object> SavePlanAsync(Guid? id, string code, string name, string? description, int? maxStudents, int? maxUsers, int? maxSchools, int? maxCampuses, bool isActive, PlatformActor actor, CancellationToken ct)
    {
        if (string.IsNullOrWhiteSpace(code) || string.IsNullOrWhiteSpace(name))
            throw new PlatformRuleException(400, "Plan code and name are required.");
        var normalized = code.Trim().ToLowerInvariant();
        SubscriptionPlan plan;
        if (id.HasValue)
        {
            plan = await db.SubscriptionPlans.FirstOrDefaultAsync(p => p.Id == id, ct)
                ?? throw new PlatformRuleException(404, "Plan not found.");
        }
        else
        {
            if (await db.SubscriptionPlans.AnyAsync(p => p.Code == normalized, ct))
                throw new PlatformRuleException(409, "A plan with this code already exists.");
            plan = new SubscriptionPlan { Code = normalized, CreatedBy = actor.Email };
            db.SubscriptionPlans.Add(plan);
        }
        plan.Name = name.Trim();
        plan.Description = description;
        plan.MaxStudents = maxStudents;
        plan.MaxUsers = maxUsers;
        plan.MaxSchools = maxSchools;
        plan.MaxCampuses = maxCampuses;
        plan.IsActive = isActive;
        plan.UpdatedBy = actor.Email;
        Audit(actor, id.HasValue ? "platform.plan.updated" : "platform.plan.created", "SubscriptionPlan", plan.Id.ToString(), plan.Code);
        await db.SaveChangesAsync(ct);
        return new { plan.Id, plan.Code, plan.Name, plan.MaxStudents, plan.MaxUsers, plan.MaxSchools, plan.MaxCampuses, plan.IsActive, paymentProcessing = false };
    }

    public async Task<object> ListSubscriptionsAsync(string? status, int page, int pageSize, CancellationToken ct)
    {
        page = page < 1 ? 1 : page;
        pageSize = pageSize is < 1 or > 100 ? 20 : pageSize;
        var query = db.OrganizationSubscriptions.AsNoTracking().Where(s => s.IsCurrent && !s.IsDeleted);
        if (!string.IsNullOrWhiteSpace(status))
            query = query.Where(s => s.Status == status);
        var total = await query.CountAsync(ct);
        var rows = await query.OrderByDescending(s => s.StartsAt).Skip((page - 1) * pageSize).Take(pageSize)
            .Select(s => new { s.Id, s.TenantId, s.PlanId, s.Status, s.StartsAt, s.ExpiresAt, s.Notes, s.AssignedBy })
            .ToListAsync(ct);
        var planIds = rows.Select(r => r.PlanId).Distinct().ToList();
        var tenantIds = rows.Select(r => r.TenantId).Distinct().ToList();
        var plans = await db.SubscriptionPlans.AsNoTracking().Where(p => planIds.Contains(p.Id)).Select(p => new { p.Id, p.Name, p.Code }).ToListAsync(ct);
        var orgs = await db.Tenants.AsNoTracking().Where(t => tenantIds.Contains(t.Id)).Select(t => new { t.Id, t.Name, t.Code }).ToListAsync(ct);
        var items = rows.Select(s => new
        {
            s.Id, s.TenantId, s.Status, s.StartsAt, s.ExpiresAt, s.Notes, s.AssignedBy,
            organizationName = orgs.FirstOrDefault(o => o.Id == s.TenantId)?.Name,
            organizationCode = orgs.FirstOrDefault(o => o.Id == s.TenantId)?.Code,
            planName = plans.FirstOrDefault(p => p.Id == s.PlanId)?.Name,
            planCode = plans.FirstOrDefault(p => p.Id == s.PlanId)?.Code,
            paymentProcessing = false
        });
        return new { items, total, page, pageSize, paymentProcessing = false };
    }

    public async Task<object> AssignSubscriptionAsync(Guid organizationId, Guid planId, string status, DateTime startsAt, DateTime? expiresAt, string? notes, PlatformActor actor, CancellationToken ct)
    {
        await EnsureOrganizationAsync(organizationId, ct);
        var plan = await db.SubscriptionPlans.FirstOrDefaultAsync(p => p.Id == planId && !p.IsDeleted, ct)
            ?? throw new PlatformRuleException(404, "Subscription plan not found.");
        if (expiresAt.HasValue && expiresAt <= startsAt)
            throw new PlatformRuleException(400, "Expiry must be after the start date.");
        var allowed = new[] { "Active", "Expired", "Cancelled", "Suspended" };
        if (!allowed.Contains(status))
            throw new PlatformRuleException(400, "Status must be Active, Expired, Cancelled, or Suspended.");
        var current = await db.OrganizationSubscriptions.Where(s => s.TenantId == organizationId && s.IsCurrent && !s.IsDeleted).ToListAsync(ct);
        foreach (var row in current) row.IsCurrent = false;
        var assignment = new OrganizationSubscription
        {
            TenantId = organizationId,
            PlanId = plan.Id,
            Status = status,
            StartsAt = startsAt,
            ExpiresAt = expiresAt,
            IsCurrent = true,
            Notes = string.IsNullOrWhiteSpace(notes) ? "Administrative assignment. No payment was collected or recorded." : notes.Trim(),
            AssignedBy = actor.Email
        };
        db.OrganizationSubscriptions.Add(assignment);
        Audit(actor, "platform.subscription.assigned", "OrganizationSubscription", assignment.Id.ToString(), plan.Code, organizationId);
        await db.SaveChangesAsync(ct);
        return new { assignment.Id, assignment.TenantId, assignment.Status, assignment.StartsAt, assignment.ExpiresAt, plan.Code, paymentProcessing = false };
    }

    public async Task<object> SubscriptionHistoryAsync(Guid organizationId, CancellationToken ct)
    {
        await EnsureOrganizationAsync(organizationId, ct);
        var items = await db.OrganizationSubscriptions.AsNoTracking()
            .Where(s => s.TenantId == organizationId)
            .OrderByDescending(s => s.StartsAt)
            .Select(s => new { s.Id, s.PlanId, s.Status, s.StartsAt, s.ExpiresAt, s.IsCurrent, s.Notes, s.AssignedBy, s.CreatedAt })
            .ToListAsync(ct);
        var planIds = items.Select(i => i.PlanId).Distinct().ToList();
        var plans = await db.SubscriptionPlans.AsNoTracking().Where(p => planIds.Contains(p.Id)).Select(p => new { p.Id, p.Name, p.Code, p.MaxStudents, p.MaxUsers, p.MaxSchools, p.MaxCampuses }).ToListAsync(ct);
        return new
        {
            items = items.Select(s => new
            {
                s.Id, s.Status, s.StartsAt, s.ExpiresAt, s.IsCurrent, s.Notes, s.AssignedBy, s.CreatedAt,
                plan = plans.FirstOrDefault(p => p.Id == s.PlanId)
            }),
            paymentProcessing = false
        };
    }

    public async Task<object> GetAuditAsync(int page, int pageSize, string? search, CancellationToken ct)
    {
        page = page < 1 ? 1 : page;
        pageSize = pageSize is < 1 or > 100 ? 50 : pageSize;
        var query = db.PlatformAuditLogs.AsNoTracking().AsQueryable();
        if (!string.IsNullOrWhiteSpace(search))
        {
            var term = search.Trim().ToLowerInvariant();
            query = query.Where(a => a.Action.ToLower().Contains(term) || a.Actor.ToLower().Contains(term) || a.EntityType.ToLower().Contains(term));
        }
        var total = await query.CountAsync(ct);
        var items = await query.OrderByDescending(a => a.OccurredAt).Skip((page - 1) * pageSize).Take(pageSize)
            .Select(a => new { a.Id, a.Actor, a.Action, a.EntityType, a.EntityId, a.Details, a.OccurredAt, a.IpAddress })
            .ToListAsync(ct);
        return new { items, total, page, pageSize };
    }

    public async Task<object> GetSettingsAsync(CancellationToken ct)
    {
        var rows = await db.PlatformSettings.AsNoTracking().ToListAsync(ct);
        string Value(string key, string fallback) => rows.FirstOrDefault(r => r.Key == key)?.Value ?? fallback;
        return new
        {
            invitationExpiryDays = int.TryParse(Value("InvitationExpiryDays", "7"), out var d) ? d : 7,
            passwordResetExpiryHours = int.TryParse(Value("PasswordResetExpiryHours", "2"), out var h) ? h : 2,
            platformName = Value("PlatformName", "EduCampus Platform"),
            supportEmail = Value("SupportEmail", "platform@educampus.io"),
            paymentProcessing = false
        };
    }

    public async Task<object> UpdateSettingsAsync(int invitationExpiryDays, int passwordResetExpiryHours, string platformName, string supportEmail, PlatformActor actor, CancellationToken ct)
    {
        if (invitationExpiryDays is < 1 or > 30)
            throw new PlatformRuleException(400, "Invitation expiry must be between 1 and 30 days.");
        if (passwordResetExpiryHours is < 1 or > 48)
            throw new PlatformRuleException(400, "Password reset expiry must be between 1 and 48 hours.");
        if (string.IsNullOrWhiteSpace(platformName))
            throw new PlatformRuleException(400, "Platform name is required.");
        await UpsertSettingAsync("InvitationExpiryDays", invitationExpiryDays.ToString(), ct);
        await UpsertSettingAsync("PasswordResetExpiryHours", passwordResetExpiryHours.ToString(), ct);
        await UpsertSettingAsync("PlatformName", platformName.Trim(), ct);
        await UpsertSettingAsync("SupportEmail", supportEmail.Trim(), ct);
        Audit(actor, "platform.settings.updated", "PlatformSetting", null, platformName.Trim());
        await db.SaveChangesAsync(ct);
        return await GetSettingsAsync(ct);
    }

    private IQueryable<User> AdminUsers(Guid? organizationId)
    {
        var query = db.Users.AsNoTracking().Where(u => !u.IsDeleted && u.UserRoles.Any(r => !r.IsDeleted && AdministratorRoles.Contains(r.Role!.Name)));
        if (organizationId.HasValue) query = query.Where(u => u.TenantId == organizationId.Value);
        return query;
    }

    private IQueryable<AdminProjection> ProjectAdministrators(Guid organizationId) =>
        AdminUsers(organizationId).OrderBy(u => u.Email).Select(u => new AdminProjection(
            u.Id, u.TenantId, u.Email, u.FirstName, u.LastName, u.IsActive, u.LastLoginAt,
            db.Tenants.Where(t => t.Id == u.TenantId).Select(t => t.Name).FirstOrDefault(),
            u.UserRoles.Where(r => !r.IsDeleted && r.Role != null).Select(r => r.Role!.Name).ToArray()));

    private IQueryable<InviteProjection> ProjectInvitations(Guid? organizationId)
    {
        var query = db.UserInvitations.AsNoTracking().Where(i => !i.IsDeleted);
        if (organizationId.HasValue) query = query.Where(i => i.TenantId == organizationId.Value);
        var now = DateTime.UtcNow;
        return query.OrderByDescending(i => i.CreatedAt).Select(i => new InviteProjection(
            i.Id, i.TenantId, i.Email, i.FirstName, i.LastName, i.RoleName, i.ExpiresAt, i.AcceptedAt, i.InvitedBy, i.CreatedAt,
            i.AcceptedAt != null ? "Accepted" : i.ExpiresAt < now ? "Expired" : "Pending"));
    }

    private IQueryable<InviteProjection> ProjectInvitations(Guid organizationId) => ProjectInvitations((Guid?)organizationId);

    private async Task<object> UsageAsync(Guid organizationId, CancellationToken ct)
    {
        var schools = await db.Schools.CountAsync(s => s.TenantId == organizationId && !s.IsDeleted, ct);
        var campuses = await db.Campuses.CountAsync(c => c.TenantId == organizationId && !c.IsDeleted, ct);
        var users = await db.Users.CountAsync(u => u.TenantId == organizationId && !u.IsDeleted, ct);
        var students = await db.Students.CountAsync(s => s.TenantId == organizationId && !s.IsDeleted, ct);
        var staff = await db.Employees.CountAsync(e => e.TenantId == organizationId && !e.IsDeleted, ct);
        return new { schools, campuses, users, students, staff };
    }

    private async Task<object?> CurrentSubscriptionAsync(Guid organizationId, CancellationToken ct)
    {
        var sub = await db.OrganizationSubscriptions.AsNoTracking()
            .Where(s => s.TenantId == organizationId && s.IsCurrent && !s.IsDeleted)
            .Select(s => new { s.Id, s.PlanId, s.Status, s.StartsAt, s.ExpiresAt, s.Notes, s.AssignedBy })
            .FirstOrDefaultAsync(ct);
        if (sub is null) return null;
        var plan = await db.SubscriptionPlans.AsNoTracking()
            .Where(p => p.Id == sub.PlanId)
            .Select(p => new { p.Id, p.Code, p.Name, p.MaxStudents, p.MaxUsers, p.MaxSchools, p.MaxCampuses })
            .FirstOrDefaultAsync(ct);
        return new { sub.Id, sub.Status, sub.StartsAt, sub.ExpiresAt, sub.Notes, sub.AssignedBy, plan, paymentProcessing = false };
    }

    private async Task EnsureWithinLimitAsync(Guid organizationId, string kind, CancellationToken ct)
    {
        var sub = await db.OrganizationSubscriptions.AsNoTracking()
            .Where(s => s.TenantId == organizationId && s.IsCurrent && !s.IsDeleted && s.Status == "Active")
            .Select(s => s.PlanId)
            .FirstOrDefaultAsync(ct);
        if (sub == Guid.Empty) return;
        var plan = await db.SubscriptionPlans.AsNoTracking().FirstOrDefaultAsync(p => p.Id == sub, ct);
        if (plan is null) return;
        if (kind == "schools" && plan.MaxSchools.HasValue &&
            await db.Schools.CountAsync(s => s.TenantId == organizationId && !s.IsDeleted, ct) >= plan.MaxSchools)
            throw new PlatformRuleException(409, $"The {plan.Name} plan allows {plan.MaxSchools} schools.");
        if (kind == "campuses" && plan.MaxCampuses.HasValue &&
            await db.Campuses.CountAsync(c => c.TenantId == organizationId && !c.IsDeleted, ct) >= plan.MaxCampuses)
            throw new PlatformRuleException(409, $"The {plan.Name} plan allows {plan.MaxCampuses} campuses.");
        if (kind == "users" && plan.MaxUsers.HasValue &&
            await db.Users.CountAsync(u => u.TenantId == organizationId && !u.IsDeleted, ct) >= plan.MaxUsers)
            throw new PlatformRuleException(409, $"The {plan.Name} plan allows {plan.MaxUsers} users.");
    }

    private async Task EnsureOrganizationAsync(Guid id, CancellationToken ct)
    {
        if (!await db.Tenants.AnyAsync(t => t.Id == id, ct))
            throw new PlatformRuleException(404, "Organization not found.");
    }

    private async Task<string> UniqueSlugAsync(string slug, CancellationToken ct)
    {
        var candidate = slug;
        var n = 2;
        while (await db.Tenants.AnyAsync(t => t.Slug == candidate, ct))
            candidate = $"{slug}-{n++}";
        return candidate;
    }

    private async Task<string> UniqueCodeAsync(string name, CancellationToken ct)
    {
        var letters = new string(name.Where(char.IsLetterOrDigit).Take(6).ToArray()).ToUpperInvariant();
        if (letters.Length < 3) letters = "ORG";
        for (var attempt = 0; attempt < 8; attempt++)
        {
            var code = $"ORG-{letters}-{RandomNumberGenerator.GetInt32(1000, 10000)}";
            if (!await db.Tenants.AnyAsync(t => t.Code == code, ct)) return code;
        }
        return "ORG-" + Guid.NewGuid().ToString("N")[..10].ToUpperInvariant();
    }

    private async Task<int> InvitationDaysAsync(CancellationToken ct)
    {
        var raw = await db.PlatformSettings.Where(s => s.Key == "InvitationExpiryDays").Select(s => s.Value).FirstOrDefaultAsync(ct);
        return int.TryParse(raw, out var days) && days is >= 1 and <= 30 ? days : 7;
    }

    private async Task<int> ResetHoursAsync(CancellationToken ct)
    {
        var raw = await db.PlatformSettings.Where(s => s.Key == "PasswordResetExpiryHours").Select(s => s.Value).FirstOrDefaultAsync(ct);
        return int.TryParse(raw, out var hours) && hours is >= 1 and <= 48 ? hours : 2;
    }

    private async Task UpsertSettingAsync(string key, string value, CancellationToken ct)
    {
        var row = await db.PlatformSettings.FirstOrDefaultAsync(s => s.Key == key, ct);
        if (row is null) db.PlatformSettings.Add(new PlatformSetting { Key = key, Value = value });
        else row.Value = value;
    }

    private void Audit(PlatformActor actor, string action, string entityType, string? entityId, string? details, Guid? tenantId = null)
    {
        db.PlatformAuditLogs.Add(new PlatformAuditLog
        {
            Actor = string.IsNullOrWhiteSpace(actor.Email) ? "platform" : actor.Email,
            Action = action,
            EntityType = entityType,
            EntityId = entityId,
            Details = details,
            IpAddress = actor.IpAddress,
            OccurredAt = DateTime.UtcNow
        });
        if (tenantId.HasValue)
        {
            db.AuditEvents.Add(new AuditEvent
            {
                TenantId = tenantId.Value,
                Actor = string.IsNullOrWhiteSpace(actor.Email) ? "platform" : actor.Email,
                Action = action,
                EntityType = entityType,
                EntityId = entityId,
                NewValues = details,
                IpAddress = actor.IpAddress,
                OccurredAt = DateTime.UtcNow
            });
        }
    }

    private string InviteUrl(string rawToken) =>
        $"{BaseUrl()}/accept-invitation?token={Uri.EscapeDataString(rawToken)}";

    private string BaseUrl() => config["App:BaseUrl"] ?? "http://localhost:8380";

    private async Task<bool> TrySendAsync(string to, string subject, string html, string text, CancellationToken ct)
    {
        if (!emailDelivery.IsConfigured) return false;
        return await emailDelivery.SendAsync(new EmailDeliveryRequest(to, subject, html, text), ct);
    }

    private string GeneratePlatformToken(PlatformAdmin admin)
    {
        var secret = config["Jwt:Secret"] ?? throw new InvalidOperationException("Jwt:Secret is required");
        var key = new SymmetricSecurityKey(Encoding.UTF8.GetBytes(secret));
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

    private async Task<Microsoft.EntityFrameworkCore.Storage.IDbContextTransaction?> BeginAsync(CancellationToken ct)
    {
        if (!db.Database.IsRelational()) return null;
        return await db.Database.BeginTransactionAsync(ct);
    }

    private static async Task CommitAsync(Microsoft.EntityFrameworkCore.Storage.IDbContextTransaction? tx, CancellationToken ct)
    {
        if (tx is not null) await tx.CommitAsync(ct);
    }

    private static async Task RollbackAsync(Microsoft.EntityFrameworkCore.Storage.IDbContextTransaction? tx, CancellationToken ct)
    {
        if (tx is not null) await tx.RollbackAsync(ct);
    }

    public static string HashToken(string raw) =>
        Convert.ToBase64String(SHA256.HashData(Encoding.UTF8.GetBytes(raw)));

    public static string NewToken() => Convert.ToBase64String(RandomNumberGenerator.GetBytes(32));

    public static string Slugify(string value)
    {
        var slug = Regex.Replace(value.Trim().ToLowerInvariant(), @"[^a-z0-9]+", "-").Trim('-');
        return string.IsNullOrEmpty(slug) ? "org" : slug;
    }

    private sealed record AdminProjection(Guid Id, Guid TenantId, string Email, string FirstName, string LastName, bool IsActive, DateTime? LastLoginAt, string? OrganizationName, string[] Roles);
    private sealed record InviteProjection(Guid Id, Guid TenantId, string Email, string FirstName, string LastName, string RoleName, DateTime ExpiresAt, DateTime? AcceptedAt, string InvitedBy, DateTime CreatedAt, string Status);
}
