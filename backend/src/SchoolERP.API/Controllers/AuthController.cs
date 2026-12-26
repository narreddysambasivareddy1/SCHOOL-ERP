using System.Security.Claims;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using SchoolERP.Application.DTOs;
using SchoolERP.Application.Interfaces;

namespace SchoolERP.API.Controllers;

public record SwitchSchoolRequest(Guid SchoolId);

[ApiController]
[Route("api/auth")]
public class AuthController(IAuthService authService) : ControllerBase
{
    [HttpPost("login")]
    public async Task<IActionResult> Login(
        [FromBody] LoginRequest request,
        [FromHeader(Name = "X-Tenant-Id")] Guid? tenantId,
        CancellationToken ct)
    {
        if (string.IsNullOrWhiteSpace(request.SchoolCode) && (tenantId is null || tenantId == Guid.Empty))
            return BadRequest(new { error = "School code is required" });

        var result = await authService.LoginAsync(request, tenantId, ct);
        if (result is null) return Unauthorized(new { error = "Invalid credentials or school code" });
        return Ok(result);
    }

    [HttpPost("switch-school")]
    [Authorize(Roles = "OrganizationAdmin")]
    public async Task<IActionResult> SwitchSchool([FromBody] SwitchSchoolRequest request, CancellationToken ct)
    {
        if (!Guid.TryParse(User.FindFirstValue("sub"), out var userId) ||
            !Guid.TryParse(User.FindFirstValue("tid"), out var tenantId))
            return Unauthorized();

        var result = await authService.SwitchSchoolAsync(userId, tenantId, request.SchoolId, ct);
        return result is null ? Forbid() : Ok(result);
    }
}
