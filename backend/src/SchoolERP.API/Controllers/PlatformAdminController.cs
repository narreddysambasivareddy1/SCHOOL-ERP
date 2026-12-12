using System.IdentityModel.Tokens.Jwt;
using System.Security.Claims;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using SchoolERP.Infrastructure.Services;

namespace SchoolERP.API.Controllers;

public record PlatformLoginRequest(string Email, string Password);
public record CreateOrganizationRequest(
    string OrganizationName, string? Slug,
    string SchoolName, string? PrimaryColor,
    string? TimeZone, string? Locale, string? Currency,
    string AdminEmail, string AdminFirstName, string AdminLastName,
    string? OrganizationCode);
public record UpdateOrganizationRequest(string Name, bool IsActive);
public record ResetAdminPasswordRequest(string AdminEmail);
public record CreatePlatformAdminRequest(string Email, string FirstName, string LastName, string Password);
public record PlatformSchoolRequest(string Name, string? PrimaryColor, string? TimeZone, string? Locale, string? Currency);
public record PlatformCampusRequest(string Name, string? Address);
public record InviteAdministratorRequest(string Email, string FirstName, string LastName, string RoleName, Guid? SchoolId, Guid? CampusId, int? ExpiresInDays);
public record SaveSubscriptionPlanRequest(string Code, string Name, string? Description, int? MaxStudents, int? MaxUsers, int? MaxSchools, int? MaxCampuses, bool IsActive);
public record AssignSubscriptionRequest(Guid PlanId, string Status, DateTime StartsAt, DateTime? ExpiresAt, string? Notes);
public record UpdatePlatformSettingsRequest(int InvitationExpiryDays, int PasswordResetExpiryHours, string PlatformName, string SupportEmail);

/// <summary>
/// Platform-level administration — belongs to the software provider, not any tenant.
/// Tokens carry platform_admin and are rejected on school operational APIs.
/// </summary>
[ApiController]
[Route("api/platform")]
[Authorize(Policy = "PlatformAdmin")]
public class PlatformAdminController(PlatformAdministrationService platform) : ControllerBase
{
    [HttpPost("auth/login")]
    [AllowAnonymous]
    public async Task<IActionResult> Login([FromBody] PlatformLoginRequest req, CancellationToken ct)
    {
        try
        {
            var result = await platform.LoginAsync(req.Email, req.Password, ClientIp(), ct);
            return result is null ? Unauthorized(new { error = "Invalid credentials." }) : Ok(result);
        }
        catch (PlatformRuleException ex)
        {
            return StatusCode(ex.StatusCode, new { error = ex.Message });
        }
    }

    [HttpGet("dashboard")]
    public Task<IActionResult> Dashboard(CancellationToken ct) =>
        Run(() => platform.GetDashboardAsync(ct));

    [HttpGet("organizations")]
    public Task<IActionResult> ListOrganizations([FromQuery] string? search, [FromQuery] string? status, [FromQuery] int page = 1, [FromQuery] int pageSize = 20, CancellationToken ct = default) =>
        Run(() => platform.ListOrganizationsAsync(search, status, page, pageSize, ct));

    [HttpGet("organizations/{id:guid}")]
    public Task<IActionResult> GetOrganization(Guid id, CancellationToken ct) =>
        Run(() => platform.GetOrganizationAsync(id, ct));

    [HttpPost("organizations")]
    public Task<IActionResult> CreateOrganization([FromBody] CreateOrganizationRequest req, CancellationToken ct) =>
        Run(() => platform.CreateOrganizationAsync(
            req.OrganizationName, req.Slug, req.OrganizationCode, req.SchoolName, req.PrimaryColor,
            req.TimeZone, req.Locale, req.Currency, req.AdminEmail, req.AdminFirstName, req.AdminLastName, Actor(), ct));

    [HttpPut("organizations/{id:guid}")]
    public Task<IActionResult> UpdateOrganization(Guid id, [FromBody] UpdateOrganizationRequest req, CancellationToken ct) =>
        Run(() => platform.UpdateOrganizationAsync(id, req.Name, req.IsActive, Actor(), ct));

    [HttpPost("organizations/{id:guid}/suspend")]
    public Task<IActionResult> Suspend(Guid id, CancellationToken ct) =>
        Run(() => platform.SetOrganizationActiveAsync(id, false, Actor(), ct));

    [HttpPost("organizations/{id:guid}/activate")]
    public Task<IActionResult> Activate(Guid id, CancellationToken ct) =>
        Run(() => platform.SetOrganizationActiveAsync(id, true, Actor(), ct));

    [HttpPost("organizations/{id:guid}/reactivate")]
    public Task<IActionResult> Reactivate(Guid id, CancellationToken ct) =>
        Run(() => platform.SetOrganizationActiveAsync(id, true, Actor(), ct));

    [HttpGet("organizations/{id:guid}/usage")]
    public Task<IActionResult> Usage(Guid id, CancellationToken ct) =>
        Run(() => platform.GetUsageAsync(id, ct));

    [HttpPost("organizations/{id:guid}/schools")]
    public Task<IActionResult> CreateSchool(Guid id, [FromBody] PlatformSchoolRequest req, CancellationToken ct) =>
        Run(() => platform.CreateSchoolAsync(id, req.Name, req.PrimaryColor, req.TimeZone, req.Locale, req.Currency, Actor(), ct));

    [HttpPut("organizations/{id:guid}/schools/{schoolId:guid}")]
    public Task<IActionResult> UpdateSchool(Guid id, Guid schoolId, [FromBody] PlatformSchoolRequest req, CancellationToken ct) =>
        Run(() => platform.UpdateSchoolAsync(id, schoolId, req.Name, req.PrimaryColor, req.TimeZone, req.Locale, req.Currency, Actor(), ct));

    [HttpGet("campuses")]
    public Task<IActionResult> ListCampuses([FromQuery] Guid? organizationId, [FromQuery] string? search, [FromQuery] string? status, [FromQuery] int page = 1, [FromQuery] int pageSize = 20, CancellationToken ct = default) =>
        Run(() => platform.ListCampusesAsync(organizationId, search, status, page, pageSize, ct));

    [HttpPost("organizations/{id:guid}/schools/{schoolId:guid}/campuses")]
    public Task<IActionResult> CreateCampus(Guid id, Guid schoolId, [FromBody] PlatformCampusRequest req, CancellationToken ct) =>
        Run(() => platform.CreateCampusAsync(id, schoolId, req.Name, req.Address, Actor(), ct));

    [HttpPut("campuses/{campusId:guid}")]
    public Task<IActionResult> UpdateCampus(Guid campusId, [FromBody] PlatformCampusRequest req, CancellationToken ct) =>
        Run(() => platform.UpdateCampusAsync(campusId, req.Name, req.Address, Actor(), ct));

    [HttpPost("campuses/{campusId:guid}/suspend")]
    public Task<IActionResult> SuspendCampus(Guid campusId, CancellationToken ct) =>
        Run(() => platform.SetCampusActiveAsync(campusId, false, Actor(), ct));

    [HttpPost("campuses/{campusId:guid}/activate")]
    public Task<IActionResult> ActivateCampus(Guid campusId, CancellationToken ct) =>
        Run(() => platform.SetCampusActiveAsync(campusId, true, Actor(), ct));

    [HttpGet("administrators")]
    public Task<IActionResult> ListAdministrators([FromQuery] Guid? organizationId, [FromQuery] string? search, [FromQuery] string? status, CancellationToken ct) =>
        Run(() => platform.ListAdministratorsAsync(organizationId, search, status, ct));

    [HttpPost("organizations/{id:guid}/invitations")]
    public Task<IActionResult> Invite(Guid id, [FromBody] InviteAdministratorRequest req, CancellationToken ct) =>
        Run(() => platform.InviteAdministratorAsync(id, req.Email, req.FirstName, req.LastName, req.RoleName, req.SchoolId, req.CampusId, req.ExpiresInDays, Actor(), ct));

    [HttpPost("organizations/{id:guid}/invitations/{invitationId:guid}/resend")]
    public Task<IActionResult> Resend(Guid id, Guid invitationId, CancellationToken ct) =>
        Run(() => platform.ResendInvitationAsync(id, invitationId, Actor(), ct));

    [HttpPost("organizations/{id:guid}/administrators/{userId:guid}/suspend")]
    public Task<IActionResult> SuspendAdministrator(Guid id, Guid userId, CancellationToken ct) =>
        Run(() => platform.SetAdministratorActiveAsync(id, userId, false, Actor(), ct));

    [HttpPost("organizations/{id:guid}/administrators/{userId:guid}/activate")]
    public Task<IActionResult> ActivateAdministrator(Guid id, Guid userId, CancellationToken ct) =>
        Run(() => platform.SetAdministratorActiveAsync(id, userId, true, Actor(), ct));

    [HttpGet("organizations/{id:guid}/administrators/{userId:guid}/activity")]
    public Task<IActionResult> AdministratorActivity(Guid id, Guid userId, CancellationToken ct) =>
        Run(() => platform.GetAdministratorActivityAsync(id, userId, ct));

    [HttpPost("organizations/{id:guid}/reset-admin")]
    public Task<IActionResult> ResetAdminPassword(Guid id, [FromBody] ResetAdminPasswordRequest req, CancellationToken ct) =>
        Run(() => platform.RequestAdministratorResetAsync(id, req.AdminEmail, Actor(), ct));

    [HttpGet("admins")]
    public Task<IActionResult> ListAdmins(CancellationToken ct) =>
        Run(() => platform.ListPlatformAdminsAsync(ct));

    [HttpPost("admins")]
    public Task<IActionResult> CreateAdmin([FromBody] CreatePlatformAdminRequest req, CancellationToken ct) =>
        Run(() => platform.CreatePlatformAdminAsync(req.Email, req.FirstName, req.LastName, req.Password, Actor(), ct));

    [HttpPost("admins/{id:guid}/suspend")]
    public Task<IActionResult> SuspendAdmin(Guid id, CancellationToken ct) =>
        Run(() => platform.SetPlatformAdminActiveAsync(id, false, Actor(), ct));

    [HttpPost("admins/{id:guid}/activate")]
    public Task<IActionResult> ActivateAdmin(Guid id, CancellationToken ct) =>
        Run(() => platform.SetPlatformAdminActiveAsync(id, true, Actor(), ct));

    [HttpGet("subscriptions/plans")]
    public Task<IActionResult> Plans(CancellationToken ct) =>
        Run(() => platform.ListPlansAsync(ct));

    [HttpPost("subscriptions/plans")]
    public Task<IActionResult> CreatePlan([FromBody] SaveSubscriptionPlanRequest req, CancellationToken ct) =>
        Run(() => platform.SavePlanAsync(null, req.Code, req.Name, req.Description, req.MaxStudents, req.MaxUsers, req.MaxSchools, req.MaxCampuses, req.IsActive, Actor(), ct));

    [HttpPut("subscriptions/plans/{id:guid}")]
    public Task<IActionResult> UpdatePlan(Guid id, [FromBody] SaveSubscriptionPlanRequest req, CancellationToken ct) =>
        Run(() => platform.SavePlanAsync(id, req.Code, req.Name, req.Description, req.MaxStudents, req.MaxUsers, req.MaxSchools, req.MaxCampuses, req.IsActive, Actor(), ct));

    [HttpGet("subscriptions")]
    public Task<IActionResult> Subscriptions([FromQuery] string? status, [FromQuery] int page = 1, [FromQuery] int pageSize = 20, CancellationToken ct = default) =>
        Run(() => platform.ListSubscriptionsAsync(status, page, pageSize, ct));

    [HttpPost("organizations/{id:guid}/subscription")]
    public Task<IActionResult> AssignSubscription(Guid id, [FromBody] AssignSubscriptionRequest req, CancellationToken ct) =>
        Run(() => platform.AssignSubscriptionAsync(id, req.PlanId, req.Status, req.StartsAt, req.ExpiresAt, req.Notes, Actor(), ct));

    [HttpGet("organizations/{id:guid}/subscription/history")]
    public Task<IActionResult> SubscriptionHistory(Guid id, CancellationToken ct) =>
        Run(() => platform.SubscriptionHistoryAsync(id, ct));

    [HttpGet("audit")]
    public Task<IActionResult> GetAuditLog([FromQuery] int page = 1, [FromQuery] int pageSize = 50, [FromQuery] string? search = null, CancellationToken ct = default) =>
        Run(() => platform.GetAuditAsync(page, pageSize, search, ct));

    [HttpGet("settings")]
    public Task<IActionResult> GetSettings(CancellationToken ct) =>
        Run(() => platform.GetSettingsAsync(ct));

    [HttpPut("settings")]
    public Task<IActionResult> UpdateSettings([FromBody] UpdatePlatformSettingsRequest req, CancellationToken ct) =>
        Run(() => platform.UpdateSettingsAsync(req.InvitationExpiryDays, req.PasswordResetExpiryHours, req.PlatformName, req.SupportEmail, Actor(), ct));

    private async Task<IActionResult> Run(Func<Task<object>> action)
    {
        try
        {
            return Ok(await action());
        }
        catch (PlatformRuleException ex)
        {
            return StatusCode(ex.StatusCode, new { error = ex.Message });
        }
    }

    private PlatformActor Actor() => new(
        User.FindFirstValue(JwtRegisteredClaimNames.Email) ?? "platform",
        ClientIp(),
        Guid.TryParse(User.FindFirstValue(JwtRegisteredClaimNames.Sub), out var id) ? id : null);

    private string? ClientIp() => HttpContext.Connection.RemoteIpAddress?.ToString();
}
