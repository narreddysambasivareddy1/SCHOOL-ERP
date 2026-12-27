using System.IdentityModel.Tokens.Jwt;
using System.Security.Claims;
using FluentAssertions;
using Microsoft.AspNetCore.Http;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Configuration;
using SchoolERP.API.Authorization;
using SchoolERP.API.Controllers;
using SchoolERP.Application.Interfaces;
using SchoolERP.Domain.Entities;
using SchoolERP.Infrastructure.Data;
using SchoolERP.Infrastructure.Services;
using Xunit;

namespace SchoolERP.Tests.Unit;

public class PlatformAdministrationServiceTests
{
    [Fact]
    public async Task Login_RejectsInvalidCredentials()
    {
        await using var db = CreateDb();
        var service = CreateService(db);
        var result = await service.LoginAsync("nobody@educampus.io", "wrong-password", "127.0.0.1", CancellationToken.None);
        result.Should().BeNull();
        (await db.PlatformAuditLogs.CountAsync(a => a.Action == "platform.login.failed")).Should().Be(1);
    }

    [Fact]
    public async Task Login_IssuesPlatformTokenWithoutTenantClaim()
    {
        await using var db = CreateDb();
        db.PlatformAdmins.Add(new PlatformAdmin
        {
            Email = "platform@educampus.io",
            FirstName = "Platform",
            LastName = "Admin",
            PasswordHash = BCrypt.Net.BCrypt.HashPassword("Admin@1234"),
            IsActive = true
        });
        await db.SaveChangesAsync();
        var service = CreateService(db);
        var result = await service.LoginAsync("platform@educampus.io", "Admin@1234", "127.0.0.1", CancellationToken.None);
        var token = result!.GetType().GetProperty("accessToken")!.GetValue(result)!.ToString();
        var jwt = new JwtSecurityTokenHandler().ReadJwtToken(token);
        jwt.Claims.Should().Contain(c => c.Type == "platform_admin" && c.Value == "true");
        jwt.Claims.Should().NotContain(c => c.Type == "tid");
    }

    [Fact]
    public void PlatformToken_IsBlockedFromSchoolApis()
    {
        var platform = new ClaimsPrincipal(new ClaimsIdentity(
            [new Claim("platform_admin", "true"), new Claim("role", "PlatformAdmin")], "Bearer"));
        var school = new ClaimsPrincipal(new ClaimsIdentity(
            [new Claim("role", "SchoolAdmin"), new Claim("tid", Guid.NewGuid().ToString())], "Bearer"));

        PlatformIsolation.BlocksSchoolApi(platform, "/api/schools/abc/students").Should().BeTrue();
        PlatformIsolation.BlocksSchoolApi(platform, "/api/platform/organizations").Should().BeFalse();
        PlatformIsolation.BlocksSchoolApi(school, "/api/schools/abc/students").Should().BeFalse();
    }

    [Fact]
    public async Task CreateOrganization_InvitesFirstAdministrator_AndAcceptsInvitation()
    {
        await using var db = CreateDb();
        var service = CreateService(db);
        var created = await service.CreateOrganizationAsync(
            "North Ridge Trust", "north-ridge", "ORG-NORTH", "North Ridge School", "#6258df",
            "Asia/Kolkata", "en-IN", "INR", "ada@northridge.edu", "Ada", "Rao",
            new PlatformActor("platform@educampus.io", "127.0.0.1", Guid.NewGuid()), CancellationToken.None);

        var inviteUrl = created.GetType().GetProperty("inviteUrl")!.GetValue(created)!.ToString()!;
        inviteUrl.Should().Contain("/accept-invitation?token=");
        (await db.Tenants.CountAsync()).Should().Be(1);
        (await db.Schools.CountAsync()).Should().Be(1);
        (await db.Campuses.CountAsync()).Should().Be(1);
        (await db.UserInvitations.CountAsync()).Should().Be(1);
        (await db.PlatformAuditLogs.AnyAsync(a => a.Action == "platform.organization.created")).Should().BeTrue();

        var token = Uri.UnescapeDataString(new Uri(inviteUrl).Query.Split('=')[1]);
        var controller = new OrganizationController(db, Config(), new NoEmail());
        controller.ControllerContext.HttpContext = new DefaultHttpContext();
        var accepted = await controller.AcceptInvitation(new AcceptInvitationRequest(token, "Password@123"), CancellationToken.None);
        accepted.Should().BeOfType<Microsoft.AspNetCore.Mvc.OkObjectResult>();
        var user = await db.Users.Include(u => u.UserRoles).ThenInclude(r => r.Role).SingleAsync();
        user.Email.Should().Be("ada@northridge.edu");
        user.UserRoles.Should().Contain(r => r.Role!.Name == "OrganizationAdmin" && r.SchoolId == null);
    }

    [Fact]
    public async Task CreateOrganization_RejectsDuplicateCodeAndSlug()
    {
        await using var db = CreateDb();
        var service = CreateService(db);
        var actor = new PlatformActor("platform@educampus.io", null, null);
        await service.CreateOrganizationAsync("North Ridge", "north-ridge", "ORG-NORTH", "School", null, null, null, null, "a@n.edu", "A", "B", actor, CancellationToken.None);
        var schools = await db.Schools.CountAsync();
        var act = () => service.CreateOrganizationAsync("Other", "north-ridge", "ORG-OTHER", "School", null, null, null, null, "b@n.edu", "A", "B", actor, CancellationToken.None);
        await act.Should().ThrowAsync<PlatformRuleException>().Where(ex => ex.StatusCode == 409);
        var code = () => service.CreateOrganizationAsync("Other", "other-ridge", "ORG-NORTH", "School", null, null, null, null, "c@n.edu", "A", "B", actor, CancellationToken.None);
        await code.Should().ThrowAsync<PlatformRuleException>().Where(ex => ex.StatusCode == 409);
        (await db.Schools.CountAsync()).Should().Be(schools);
    }

    [Fact]
    public async Task Organization_CanBeListedUpdatedSuspendedAndReactivated()
    {
        await using var db = CreateDb();
        var service = CreateService(db);
        var actor = new PlatformActor("platform@educampus.io", null, null);
        var created = await service.CreateOrganizationAsync("Harbor", "harbor", null, "Harbor School", null, null, null, null, "lead@harbor.edu", "Lea", "D", actor, CancellationToken.None);
        var id = (Guid)created.GetType().GetProperty("id")!.GetValue(created)!;

        var listed = await service.ListOrganizationsAsync("harb", "active", 1, 20, CancellationToken.None);
        listed.GetType().GetProperty("total")!.GetValue(listed).Should().Be(1);

        await service.UpdateOrganizationAsync(id, "Harbor Trust", true, actor, CancellationToken.None);
        (await db.Tenants.SingleAsync()).Name.Should().Be("Harbor Trust");

        await service.SetOrganizationActiveAsync(id, false, actor, CancellationToken.None);
        (await db.Tenants.SingleAsync()).IsActive.Should().BeFalse();
        await service.SetOrganizationActiveAsync(id, true, actor, CancellationToken.None);
        (await db.Tenants.SingleAsync()).IsActive.Should().BeTrue();
        (await db.PlatformAuditLogs.AnyAsync(a => a.Action == "platform.organization.suspended")).Should().BeTrue();
        (await db.AuditEvents.AnyAsync(a => a.TenantId == id && a.Action == "platform.organization.activated")).Should().BeTrue();
    }

    [Fact]
    public async Task CampusManagement_StaysInsideTheOrganization()
    {
        await using var db = CreateDb();
        var service = CreateService(db);
        var actor = new PlatformActor("platform@educampus.io", null, null);
        var first = await service.CreateOrganizationAsync("Alpha", "alpha", "ORG-ALPHA", "Alpha School", null, null, null, null, "a@alpha.edu", "A", "A", actor, CancellationToken.None);
        var second = await service.CreateOrganizationAsync("Beta", "beta", "ORG-BETA", "Beta School", null, null, null, null, "b@beta.edu", "B", "B", actor, CancellationToken.None);
        var alphaId = (Guid)first.GetType().GetProperty("id")!.GetValue(first)!;
        var betaId = (Guid)second.GetType().GetProperty("id")!.GetValue(second)!;
        var schoolId = (Guid)first.GetType().GetProperty("schoolId")!.GetValue(first)!;

        var campus = await service.CreateCampusAsync(alphaId, schoolId, "West Campus", "Ring road", actor, CancellationToken.None);
        var campusId = (Guid)(campus.GetType().GetProperty("id") ?? campus.GetType().GetProperty("Id"))!.GetValue(campus)!;
        await service.UpdateCampusAsync(campusId, "West Campus Annex", "Ring road 2", actor, CancellationToken.None);
        await service.SetCampusActiveAsync(campusId, false, actor, CancellationToken.None);

        var saved = await db.Campuses.SingleAsync(c => c.Id == campusId);
        saved.TenantId.Should().Be(alphaId);
        saved.Name.Should().Be("West Campus Annex");
        saved.IsActive.Should().BeFalse();

        var beta = await service.GetOrganizationAsync(betaId, CancellationToken.None);
        var schools = (System.Collections.IEnumerable)beta.GetType().GetProperty("schools")!.GetValue(beta)!;
        schools.Cast<object>().Should().ContainSingle();
        (await db.Campuses.CountAsync(c => c.TenantId == betaId && c.Name == "West Campus Annex")).Should().Be(0);
    }

    [Fact]
    public async Task OrganizationAdministrator_CannotBeInvitedAsStudent_OrChangedAcrossTenants()
    {
        await using var db = CreateDb();
        var service = CreateService(db);
        var actor = new PlatformActor("platform@educampus.io", null, null);
        var created = await service.CreateOrganizationAsync("Gamma", "gamma", "ORG-GAMMA", "Gamma School", null, null, null, null, "lead@gamma.edu", "G", "A", actor, CancellationToken.None);
        var id = (Guid)created.GetType().GetProperty("id")!.GetValue(created)!;
        db.Roles.Add(new Role { Name = "Student" });
        var adminRole = await db.Roles.SingleAsync(r => r.Name == "OrganizationAdmin");
        var user = new User { TenantId = id, Email = "ops@gamma.edu", FirstName = "Ops", LastName = "User", PasswordHash = "x", IsActive = true };
        user.UserRoles.Add(new UserRole { RoleId = adminRole.Id });
        db.Users.Add(user);
        await db.SaveChangesAsync();

        var invite = () => service.InviteAdministratorAsync(id, "student@gamma.edu", "Stu", "Dent", "Student", null, null, 7, actor, CancellationToken.None);
        await invite.Should().ThrowAsync<PlatformRuleException>().Where(ex => ex.StatusCode == 400);

        var otherOrg = Guid.NewGuid();
        var cross = () => service.SetAdministratorActiveAsync(otherOrg, user.Id, false, actor, CancellationToken.None);
        await cross.Should().ThrowAsync<PlatformRuleException>().Where(ex => ex.StatusCode == 404);
        (await db.Users.SingleAsync(u => u.Id == user.Id)).IsActive.Should().BeTrue();
    }

    private static AppDbContext CreateDb()
    {
        var options = new DbContextOptionsBuilder<AppDbContext>()
            .UseInMemoryDatabase(Guid.NewGuid().ToString())
            .Options;
        return new AppDbContext(options);
    }

    private static PlatformAdministrationService CreateService(AppDbContext db) =>
        new(db, Config(), new NoEmail());

    private static IConfiguration Config() => new ConfigurationBuilder().AddInMemoryCollection(new Dictionary<string, string?>
    {
        ["Jwt:Secret"] = "unit-test-secret-key-must-be-long-enough",
        ["Jwt:Issuer"] = "schoolerp",
        ["Jwt:Audience"] = "schoolerp-clients",
        ["App:BaseUrl"] = "http://localhost:8380"
    }).Build();

    private sealed class NoEmail : IEmailDeliveryService
    {
        public bool IsConfigured => false;
        public Task<bool> SendAsync(EmailDeliveryRequest request, CancellationToken ct = default) => Task.FromResult(false);
    }
}
