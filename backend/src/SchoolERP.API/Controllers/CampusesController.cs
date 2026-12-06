using System.Security.Claims;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using SchoolERP.API.Authorization;
using SchoolERP.Domain.Entities;
using SchoolERP.Infrastructure.Data;

namespace SchoolERP.API.Controllers;

public record SaveCampusRequest(string Name, string? Address, bool IsActive = true);

[ApiController]
[Route("api/schools/{schoolId:guid}/campuses")]
[Authorize]
public class CampusesController(AppDbContext db) : ControllerBase
{
    [HttpGet]
    public async Task<IActionResult> GetAll(Guid schoolId, CancellationToken ct)
    {
        if (!TryGetScope(out var tenantId, out var sessionSchoolId, out var campusId))
            return Unauthorized();
        if (sessionSchoolId != schoolId) return Forbid();
        if (!await SchoolExists(schoolId, tenantId, ct)) return NotFound();

        var campusesQuery = db.Campuses
            .Where(c => c.TenantId == tenantId && c.SchoolId == schoolId);
        if (campusId.HasValue)
            campusesQuery = campusesQuery.Where(c => c.Id == campusId.Value);

        var campuses = await campusesQuery
            .OrderBy(c => c.Name)
            .Select(c => new { c.Id, c.Name, c.Address, c.IsActive })
            .ToListAsync(ct);

        return Ok(campuses);
    }

    [HttpPost]
    [Authorize(Roles = RoleNames.Leadership)]
    public async Task<IActionResult> Create(Guid schoolId, [FromBody] SaveCampusRequest request, CancellationToken ct)
    {
        if (string.IsNullOrWhiteSpace(request.Name))
            return BadRequest(new { error = "Campus name is required." });

        if (!TryGetScope(out var tenantId, out var sessionSchoolId, out var campusId))
            return Unauthorized();
        if (sessionSchoolId != schoolId || campusId.HasValue) return Forbid();
        if (!await SchoolExists(schoolId, tenantId, ct)) return NotFound();

        var duplicate = await db.Campuses.AnyAsync(c =>
            c.TenantId == tenantId && c.SchoolId == schoolId &&
            c.Name.ToLower() == request.Name.Trim().ToLower(), ct);
        if (duplicate) return Conflict(new { error = "A campus with this name already exists in the school." });

        var campus = new Campus
        {
            TenantId = tenantId,
            SchoolId = schoolId,
            Name = request.Name.Trim(),
            Address = string.IsNullOrWhiteSpace(request.Address) ? null : request.Address.Trim(),
            IsActive = request.IsActive
        };
        db.Campuses.Add(campus);
        await db.SaveChangesAsync(ct);

        return CreatedAtAction(nameof(GetAll), new { schoolId }, new
        {
            campus.Id, campus.Name, campus.Address, campus.IsActive
        });
    }

    [HttpPut("{campusId:guid}")]
    [Authorize(Roles = RoleNames.Leadership)]
    public async Task<IActionResult> Update(
        Guid schoolId, Guid campusId, [FromBody] SaveCampusRequest request, CancellationToken ct)
    {
        if (string.IsNullOrWhiteSpace(request.Name))
            return BadRequest(new { error = "Campus name is required." });

        if (!TryGetScope(out var tenantId, out var sessionSchoolId, out var assignedCampusId))
            return Unauthorized();
        if (sessionSchoolId != schoolId || (assignedCampusId.HasValue && assignedCampusId.Value != campusId))
            return Forbid();

        var campus = await db.Campuses.FirstOrDefaultAsync(c =>
            c.Id == campusId && c.TenantId == tenantId && c.SchoolId == schoolId, ct);
        if (campus is null) return NotFound();

        var duplicate = await db.Campuses.AnyAsync(c =>
            c.Id != campusId && c.TenantId == tenantId && c.SchoolId == schoolId &&
            c.Name.ToLower() == request.Name.Trim().ToLower(), ct);
        if (duplicate) return Conflict(new { error = "A campus with this name already exists in the school." });

        campus.Name = request.Name.Trim();
        campus.Address = string.IsNullOrWhiteSpace(request.Address) ? null : request.Address.Trim();
        campus.IsActive = request.IsActive;
        await db.SaveChangesAsync(ct);

        return Ok(new { campus.Id, campus.Name, campus.Address, campus.IsActive });
    }

    private bool TryGetScope(out Guid tenantId, out Guid? schoolId, out Guid? campusId)
    {
        tenantId = Guid.Empty;
        schoolId = null;
        campusId = null;

        if (!Guid.TryParse(User.FindFirstValue("tid"), out tenantId) || tenantId == Guid.Empty)
            return false;

        if (Guid.TryParse(User.FindFirstValue("sid"), out var parsedSchoolId))
            schoolId = parsedSchoolId;
        if (Guid.TryParse(User.FindFirstValue("cid"), out var parsedCampusId))
            campusId = parsedCampusId;

        return schoolId.HasValue;
    }

    private Task<bool> SchoolExists(Guid schoolId, Guid tenantId, CancellationToken ct) =>
        db.Schools.AnyAsync(s => s.Id == schoolId && s.TenantId == tenantId && !s.IsDeleted, ct);
}
