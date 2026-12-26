using System.Security.Claims;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using SchoolERP.API.Authorization;
using SchoolERP.Application.DTOs;
using SchoolERP.Application.Interfaces;
using SchoolERP.Domain.Entities;
using SchoolERP.Infrastructure.Data;

namespace SchoolERP.API.Controllers;

public record GuardianRequest(string FirstName, string LastName, string Relationship, string Phone, string? Email, bool IsPrimary, bool ReceivesNotifications = true);

[ApiController]
[Route("api/schools/{schoolId}/students")]
[Authorize]
public class StudentsController(IStudentService studentService, IAuditService auditService, AppDbContext db) : ControllerBase
{
    [HttpGet("me")]
    [Authorize(Roles = "Student")]
    public async Task<IActionResult> Me(Guid schoolId, CancellationToken ct)
    {
        var tenantId = Guid.Parse(User.FindFirstValue("tid")!);
        var userId = StudentAccess.UserId(User);
        if (userId is null) return Unauthorized();
        var student = await db.Students.AsNoTracking()
            .Where(s => s.SchoolId == schoolId && s.TenantId == tenantId && s.UserId == userId && !s.IsDeleted)
            .Select(s => new { s.Id, s.StudentCode, s.FirstName, s.LastName })
            .FirstOrDefaultAsync(ct);
        return student is null ? NotFound() : Ok(student);
    }

    [HttpGet]
    [Authorize(Roles = RoleNames.StudentDirectory)]
    public async Task<IActionResult> GetAll(Guid schoolId, [FromQuery] Guid academicYearId,
        [FromQuery] int page = 1, [FromQuery] int pageSize = 25, [FromQuery] string? search = null, CancellationToken ct = default)
    {
        if (pageSize > 100) pageSize = 100;
        var denied = await SchoolScope.DenyIfOutsideScope(User, db, schoolId, ct);
        if (denied is not null) return denied;
        var tenantId = Guid.Parse(User.FindFirstValue("tid")!);
        var (campusId, campusScopedOnly) = CampusListScope(User);
        var result = await studentService.GetStudentsAsync(
            schoolId, tenantId, academicYearId, page, pageSize, search,
            TeacherDirectoryUserId(User), campusId, campusScopedOnly, ct);
        return Ok(result);
    }

    private static Guid? TeacherDirectoryUserId(ClaimsPrincipal user)
    {
        if (!StudentAccess.InRole(user, "Teacher")) return null;
        if (StudentAccess.InRole(user, "SchoolAdmin")
            || StudentAccess.InRole(user, "OrganizationAdmin")
            || StudentAccess.InRole(user, "PlatformSuperAdmin")
            || StudentAccess.InRole(user, "CampusAdmin")
            || StudentAccess.InRole(user, "AdmissionOfficer")
            || StudentAccess.InRole(user, "FrontOffice")
            || StudentAccess.InRole(user, "Accountant")
            || StudentAccess.InRole(user, "AttendanceOfficer"))
            return null;
        return StudentAccess.UserId(user) ?? Guid.Empty;
    }

    private static (Guid? CampusId, bool ScopedOnly) CampusListScope(ClaimsPrincipal user)
    {
        if (!StudentAccess.InRole(user, "CampusAdmin")) return (null, false);
        if (StudentAccess.IsLeadership(user)
            || StudentAccess.InRole(user, "AdmissionOfficer")
            || StudentAccess.InRole(user, "FrontOffice")
            || StudentAccess.InRole(user, "Accountant")
            || StudentAccess.InRole(user, "AttendanceOfficer"))
            return (null, false);
        Guid? campusId = Guid.TryParse(user.FindFirstValue("cid"), out var parsed) ? parsed : null;
        return (campusId, true);
    }

    [HttpGet("{id}")]
    public async Task<IActionResult> Get(Guid schoolId, Guid id, CancellationToken ct)
    {
        var tenantId = Guid.Parse(User.FindFirstValue("tid")!);
        if (!await StudentAccess.CanReadStudent(db, User, schoolId, tenantId, id, ct))
            return Forbid();
        var student = await studentService.GetStudentAsync(id, schoolId, ct);
        return student is null ? NotFound() : Ok(student);
    }

    [HttpPut("{id:guid}")]
    [Authorize(Roles = RoleNames.AdmissionsWrite)]
    public async Task<IActionResult> Update(Guid schoolId, Guid id, [FromBody] UpdateStudentRequest request, CancellationToken ct)
    {
        var tenantId = Guid.Parse(User.FindFirstValue("tid")!);
        var actor = User.FindFirstValue(ClaimTypes.Email) ?? User.FindFirstValue("email") ?? "unknown";
        try
        {
            var student = await studentService.UpdateStudentAsync(id, schoolId, tenantId, request, actor, ct);
            await auditService.LogAsync(tenantId, actor, "StudentUpdated", "Student", student.Id.ToString(),
                newValues: new { student.FirstName, student.LastName });
            return Ok(student);
        }
        catch (InvalidOperationException ex) { return BadRequest(new { error = ex.Message }); }
    }

    [HttpPost]
    [Authorize(Roles = RoleNames.AdmissionsWrite)]
    public async Task<IActionResult> Create(Guid schoolId, [FromBody] CreateStudentRequest request, CancellationToken ct)
    {
        var tenantId = Guid.Parse(User.FindFirstValue("tid")!);
        var actor = User.FindFirstValue(ClaimTypes.Email) ?? "unknown";
        StudentDetailDto student;
        try
        {
            Guid? campusId = Guid.TryParse(User.FindFirstValue("cid"), out var sessionCampus) ? sessionCampus : null;
            student = await studentService.CreateStudentAsync(request, schoolId, tenantId, actor, campusId, ct);
        }
        catch (InvalidOperationException ex) { return BadRequest(new { error = ex.Message }); }
        await auditService.LogAsync(tenantId, actor, "StudentCreated", "Student", student.Id.ToString(),
            newValues: new { student.StudentCode, student.FirstName, student.LastName });
        return CreatedAtAction(nameof(Get), new { schoolId, id = student.Id }, student);
    }

    /// <summary>Guardians linked to a student (name, relationship, phone, email, primary flag).</summary>
    [HttpGet("{id:guid}/guardians")]
    [Authorize(Roles = RoleNames.StudentDirectory)]
    public async Task<IActionResult> Guardians(Guid schoolId, Guid id, CancellationToken ct)
    {
        var denied = await SchoolScope.DenyIfOutsideScope(User, db, schoolId, ct);
        if (denied is not null) return denied;
        var tenantId = Guid.Parse(User.FindFirstValue("tid")!);
        if (!await db.Students.AnyAsync(s => s.Id == id && s.SchoolId == schoolId && s.TenantId == tenantId, ct)) return NotFound();
        var rows = await db.StudentGuardians
            .Where(sg => sg.StudentId == id && sg.TenantId == tenantId && sg.Guardian!.TenantId == tenantId)
            .OrderByDescending(sg => sg.IsPrimary).ThenBy(sg => sg.Guardian!.FirstName)
            .Select(sg => new { id = sg.GuardianId, sg.Guardian!.FirstName, sg.Guardian.LastName, sg.Relationship, sg.Guardian.Phone, sg.Guardian.Email, sg.IsPrimary, sg.ReceivesNotifications })
            .ToListAsync(ct);
        return Ok(rows);
    }

    [HttpPost("{id:guid}/guardians")]
    [Authorize(Roles = RoleNames.AdmissionsWrite)]
    public async Task<IActionResult> AddGuardian(Guid schoolId, Guid id, [FromBody] GuardianRequest body, CancellationToken ct)
    {
        var denied = await SchoolScope.DenyIfOutsideScope(User, db, schoolId, ct);
        if (denied is not null) return denied;
        var tenantId = Guid.Parse(User.FindFirstValue("tid")!);
        var actor = User.FindFirstValue(ClaimTypes.Email) ?? User.FindFirstValue("email") ?? "unknown";
        var invalid = ValidateGuardian(body);
        if (invalid is not null) return BadRequest(new { error = invalid });
        if (!await db.Students.AnyAsync(s => s.Id == id && s.SchoolId == schoolId && s.TenantId == tenantId, ct)) return NotFound();

        var hasPrimary = await db.StudentGuardians.AnyAsync(sg => sg.StudentId == id && sg.TenantId == tenantId && sg.IsPrimary, ct);
        var makePrimary = body.IsPrimary || !hasPrimary;
        if (makePrimary) await ClearPrimaryAsync(id, tenantId, null, ct);
        var guardian = new Guardian
        {
            TenantId = tenantId, FirstName = body.FirstName.Trim(), LastName = body.LastName.Trim(),
            Phone = body.Phone.Trim(), Email = string.IsNullOrWhiteSpace(body.Email) ? null : body.Email.Trim(), CreatedBy = actor
        };
        db.Guardians.Add(guardian);
        db.StudentGuardians.Add(new StudentGuardian
        {
            TenantId = tenantId, StudentId = id, GuardianId = guardian.Id, Relationship = body.Relationship.Trim(),
            IsPrimary = makePrimary, ReceivesNotifications = body.ReceivesNotifications, CreatedBy = actor
        });
        await db.SaveChangesAsync(ct);
        await auditService.LogAsync(tenantId, actor, "GuardianAdded", "Student", id.ToString(), newValues: new { guardian.FirstName, guardian.LastName, body.Relationship });
        return Ok(new { id = guardian.Id });
    }

    [HttpPut("{id:guid}/guardians/{guardianId:guid}")]
    [Authorize(Roles = RoleNames.AdmissionsWrite)]
    public async Task<IActionResult> UpdateGuardian(Guid schoolId, Guid id, Guid guardianId, [FromBody] GuardianRequest body, CancellationToken ct)
    {
        var denied = await SchoolScope.DenyIfOutsideScope(User, db, schoolId, ct);
        if (denied is not null) return denied;
        var tenantId = Guid.Parse(User.FindFirstValue("tid")!);
        var actor = User.FindFirstValue(ClaimTypes.Email) ?? User.FindFirstValue("email") ?? "unknown";
        var invalid = ValidateGuardian(body);
        if (invalid is not null) return BadRequest(new { error = invalid });
        var link = await db.StudentGuardians.Include(sg => sg.Guardian)
            .FirstOrDefaultAsync(sg => sg.StudentId == id && sg.GuardianId == guardianId && sg.TenantId == tenantId
                && sg.Student!.SchoolId == schoolId && sg.Guardian!.TenantId == tenantId, ct);
        if (link?.Guardian is null) return NotFound();
        if (body.IsPrimary && !link.IsPrimary) await ClearPrimaryAsync(id, tenantId, guardianId, ct);
        if (!body.IsPrimary && link.IsPrimary)
            return BadRequest(new { error = "A student needs a primary guardian. Mark another guardian as primary instead." });
        link.Guardian.FirstName = body.FirstName.Trim();
        link.Guardian.LastName = body.LastName.Trim();
        link.Guardian.Phone = body.Phone.Trim();
        link.Guardian.Email = string.IsNullOrWhiteSpace(body.Email) ? null : body.Email.Trim();
        link.Guardian.UpdatedBy = actor;
        link.Relationship = body.Relationship.Trim();
        link.IsPrimary = body.IsPrimary;
        link.ReceivesNotifications = body.ReceivesNotifications;
        await db.SaveChangesAsync(ct);
        await auditService.LogAsync(tenantId, actor, "GuardianUpdated", "Student", id.ToString(), newValues: new { link.Guardian.FirstName, link.Guardian.LastName });
        return Ok(new { id = guardianId });
    }

    private static string? ValidateGuardian(GuardianRequest b)
    {
        if (string.IsNullOrWhiteSpace(b.FirstName)) return "Guardian first name is required.";
        if (string.IsNullOrWhiteSpace(b.Relationship)) return "Relationship is required.";
        if (string.IsNullOrWhiteSpace(b.Phone) || b.Phone.Trim().Length < 8) return "Phone must be at least 8 characters.";
        return null;
    }

    private async Task ClearPrimaryAsync(Guid studentId, Guid tenantId, Guid? exceptGuardianId, CancellationToken ct)
    {
        var current = await db.StudentGuardians
            .Where(sg => sg.StudentId == studentId && sg.TenantId == tenantId && sg.IsPrimary && sg.GuardianId != exceptGuardianId)
            .ToListAsync(ct);
        foreach (var c in current) c.IsPrimary = false;
    }

    [HttpPost("{id:guid}/status")]
    [Authorize(Roles = RoleNames.AdmissionsWrite)]
    public async Task<IActionResult> Status(Guid schoolId, Guid id, [FromBody] StatusToggleRequest body, CancellationToken ct)
    {
        var denied = await SchoolScope.DenyIfOutsideScope(User, db, schoolId, ct);
        if (denied is not null) return denied;
        var tenantId = Guid.Parse(User.FindFirstValue("tid")!);
        try
        {
            await studentService.SetStatusAsync(id, schoolId, tenantId, body.Status, ct);
            return Ok(new { id, status = body.Status });
        }
        catch (InvalidOperationException ex) { return BadRequest(new { error = ex.Message }); }
    }

    [HttpPost("{id:guid}/photo")]
    [Authorize(Roles = RoleNames.AdmissionsWrite)]
    public async Task<IActionResult> Photo(Guid schoolId, Guid id, [FromBody] SetPhotoRequest body, CancellationToken ct)
    {
        var denied = await SchoolScope.DenyIfOutsideScope(User, db, schoolId, ct);
        if (denied is not null) return denied;
        var tenantId = Guid.Parse(User.FindFirstValue("tid")!);
        try
        {
            await studentService.SetPhotoAsync(id, schoolId, tenantId, body.PhotoUrl, ct);
            return Ok(new { id });
        }
        catch (InvalidOperationException ex) { return BadRequest(new { error = ex.Message }); }
    }
}
