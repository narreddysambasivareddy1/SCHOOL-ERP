using System.Security.Claims;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using SchoolERP.API.Authorization;
using SchoolERP.Application.DTOs;
using SchoolERP.Application.Interfaces;
using SchoolERP.Infrastructure.Data;

namespace SchoolERP.API.Controllers;

[ApiController]
[Route("api/schools/{schoolId}/employees")]
[Authorize]
public class EmployeesController(IEmployeeService employeeService, IAuditService auditService, AppDbContext db) : ControllerBase
{
    [HttpGet]
    [Authorize(Roles = RoleNames.EmployeeDirectory)]
    public async Task<IActionResult> GetAll(Guid schoolId,
        [FromQuery] int page = 1, [FromQuery] int pageSize = 25, [FromQuery] string? search = null, CancellationToken ct = default)
    {
        if (pageSize > 100) pageSize = 100;
        var denied = await SchoolScope.DenyIfOutsideScope(User, db, schoolId, ct);
        if (denied is not null) return denied;
        var tenantId = Guid.Parse(User.FindFirstValue("tid")!);
        var result = await employeeService.GetEmployeesAsync(
            schoolId, tenantId, page, pageSize, search, TeacherSelfUserId(User), ct);
        return Ok(result);
    }

    [HttpPost]
    [Authorize(Roles = RoleNames.Hr)]
    public async Task<IActionResult> Create(Guid schoolId, [FromBody] CreateEmployeeRequest request, CancellationToken ct)
    {
        var tenantId = Guid.Parse(User.FindFirstValue("tid")!);
        var actor = User.FindFirstValue(ClaimTypes.Email) ?? "unknown";
        EmployeeListDto employee;
        try
        {
            employee = await employeeService.CreateEmployeeAsync(request, schoolId, tenantId, actor, ct);
        }
        catch (InvalidOperationException ex) { return BadRequest(new { error = ex.Message }); }
        await auditService.LogAsync(tenantId, actor, "EmployeeCreated", "Employee", employee.Id.ToString(),
            newValues: new { employee.EmployeeCode, employee.FirstName, employee.LastName });
        return CreatedAtAction(nameof(GetAll), new { schoolId }, employee);
    }

    [HttpPut("{id:guid}")]
    [Authorize(Roles = RoleNames.Hr)]
    public async Task<IActionResult> Update(Guid schoolId, Guid id, [FromBody] UpdateEmployeeRequest request, CancellationToken ct)
    {
        var tenantId = Guid.Parse(User.FindFirstValue("tid")!);
        var actor = User.FindFirstValue(ClaimTypes.Email) ?? User.FindFirstValue("email") ?? "unknown";
        try
        {
            var employee = await employeeService.UpdateEmployeeAsync(id, schoolId, tenantId, request, actor, ct);
            await auditService.LogAsync(tenantId, actor, "EmployeeUpdated", "Employee", employee.Id.ToString(),
                newValues: new { employee.EmployeeCode, employee.BasicSalary });
            return Ok(employee);
        }
        catch (InvalidOperationException ex)
        {
            if (ex.Message.Contains("not found", StringComparison.OrdinalIgnoreCase))
                return NotFound(new { error = ex.Message });
            return BadRequest(new { error = ex.Message });
        }
    }

    [HttpPost("{id:guid}/status")]
    [Authorize(Roles = RoleNames.Hr)]
    public async Task<IActionResult> Status(Guid schoolId, Guid id, [FromBody] StatusToggleRequest body, CancellationToken ct)
    {
        var denied = await SchoolScope.DenyIfOutsideScope(User, db, schoolId, ct);
        if (denied is not null) return denied;
        var tenantId = Guid.Parse(User.FindFirstValue("tid")!);
        try
        {
            await employeeService.SetStatusAsync(id, schoolId, tenantId, body.Status, ct);
            return Ok(new { id, status = body.Status });
        }
        catch (InvalidOperationException ex) { return BadRequest(new { error = ex.Message }); }
    }

    [HttpPost("{id:guid}/photo")]
    [Authorize(Roles = RoleNames.Hr)]
    public async Task<IActionResult> Photo(Guid schoolId, Guid id, [FromBody] SetPhotoRequest body, CancellationToken ct)
    {
        var denied = await SchoolScope.DenyIfOutsideScope(User, db, schoolId, ct);
        if (denied is not null) return denied;
        var tenantId = Guid.Parse(User.FindFirstValue("tid")!);
        try
        {
            await employeeService.SetPhotoAsync(id, schoolId, tenantId, body.PhotoUrl, ct);
            return Ok(new { id });
        }
        catch (InvalidOperationException ex) { return BadRequest(new { error = ex.Message }); }
    }

    private static Guid? TeacherSelfUserId(ClaimsPrincipal user)
    {
        if (!StudentAccess.InRole(user, "Teacher")) return null;
        if (StudentAccess.IsLeadership(user)
            || StudentAccess.InRole(user, "HRManager")
            || StudentAccess.InRole(user, "AttendanceOfficer"))
            return null;
        return StudentAccess.UserId(user) ?? Guid.Empty;
    }
}
