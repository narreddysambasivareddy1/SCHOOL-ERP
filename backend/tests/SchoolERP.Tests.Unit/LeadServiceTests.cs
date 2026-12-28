using System.Text.RegularExpressions;
using FluentAssertions;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.Logging.Abstractions;
using SchoolERP.Application.Interfaces;
using SchoolERP.Domain.Entities;
using SchoolERP.Domain.Enums;
using SchoolERP.Infrastructure.Data;
using SchoolERP.Infrastructure.Services;
using Xunit;

namespace SchoolERP.Tests.Unit;

public class LeadServiceTests
{
    private const string Ip = "203.0.113.9";

    private static IConfiguration Config(params (string Key, string Value)[] values) =>
        new ConfigurationBuilder().AddInMemoryCollection(values.ToDictionary(v => v.Key, v => (string?)v.Value)).Build();

    private static async Task<(AppDbContext Db, LeadService Service, EnquiryService Enquiries)> Setup(IConfiguration config)
    {
        var db = new AppDbContext(new DbContextOptionsBuilder<AppDbContext>().UseInMemoryDatabase(Guid.NewGuid().ToString()).Options);
        var tenant = Guid.NewGuid();
        db.Tenants.Add(new Tenant { Id = tenant, Name = "T", Slug = "bright-future" });
        db.Schools.Add(new School { Id = Guid.NewGuid(), TenantId = tenant, Name = "S" });
        await db.SaveChangesAsync();
        var notifications = new NotificationService(db, config, NullLogger<NotificationService>.Instance, []);
        return (db, new LeadService(db, notifications, config, NullLogger<LeadService>.Instance),
            new EnquiryService(db, notifications, config, NullLogger<EnquiryService>.Instance));
    }

    private static DemoRequestOtp Request(string phone = "98765 43210") =>
        new("Ravi Kumar", "Sunrise Public School", phone, "ravi@sunrise.example", 850, "Call after 4 pm", null);

    private static readonly (string, string) Demo = ("Notifications:DemoMode", "true");

    [Fact]
    public async Task VerifiedDemoRequest_CreatesALead_AndNoSchoolEnquiry()
    {
        var (db, service, _) = await Setup(Config(Demo));
        var result = await service.RequestOtpAsync(Request(), Ip);
        await service.VerifyAsync(new DemoRequestVerify(result.ChallengeId, result.SandboxOtp!), Ip);

        var lead = await db.Leads.Include(l => l.Activities).SingleAsync();
        lead.SchoolName.Should().Be("Sunrise Public School");
        lead.Phone.Should().Be("+919876543210");
        lead.Status.Should().Be("New");
        lead.StudentCount.Should().Be(850);
        lead.NextFollowUpOn.Should().NotBeNull();
        lead.Activities.Should().ContainSingle(a => a.Action == "Created");
        (await db.Enquiries.CountAsync()).Should().Be(0);
    }

    [Fact]
    public async Task WrongCode_DoesNotCreateALead()
    {
        var (db, service, _) = await Setup(Config(Demo));
        var result = await service.RequestOtpAsync(Request(), Ip);
        var wrong = result.SandboxOtp == "000000" ? "111111" : "000000";

        var act = () => service.VerifyAsync(new DemoRequestVerify(result.ChallengeId, wrong), Ip);

        await act.Should().ThrowAsync<InvalidOperationException>();
        (await db.Leads.CountAsync()).Should().Be(0);
    }

    [Fact]
    public async Task ACodeFromTheSalesForm_CannotBeUsedToCreateASchoolEnquiry()
    {
        var (db, service, enquiries) = await Setup(Config(Demo));
        var result = await service.RequestOtpAsync(Request(), Ip);

        var act = () => enquiries.VerifyOtpAsync(new EnquiryVerifyRequest(result.ChallengeId, result.SandboxOtp!), Ip);

        await act.Should().ThrowAsync<InvalidOperationException>();
        (await db.Enquiries.CountAsync()).Should().Be(0);
    }

    [Fact]
    public async Task AskingTwiceWithTheSameNumber_UpdatesTheOpenLeadInsteadOfDuplicating()
    {
        var (db, service, _) = await Setup(Config(Demo));
        var first = await service.RequestOtpAsync(Request(), Ip);
        await service.VerifyAsync(new DemoRequestVerify(first.ChallengeId, first.SandboxOtp!), Ip);

        // The resend pause is not under test here, so age the first code.
        foreach (var c in db.EnquiryOtpChallenges) c.CreatedAt = DateTime.UtcNow.AddMinutes(-10);
        await db.SaveChangesAsync();

        var second = await service.RequestOtpAsync(Request(), Ip);
        await service.VerifyAsync(new DemoRequestVerify(second.ChallengeId, second.SandboxOtp!), Ip);

        var lead = await db.Leads.Include(l => l.Activities).SingleAsync();
        lead.Activities.Should().Contain(a => a.Action == "Requested again");
    }

    [Fact]
    public async Task Honeypot_CreatesNothing()
    {
        var (db, service, _) = await Setup(Config(Demo));
        await service.RequestOtpAsync(Request() with { Hp = "http://spam.example" }, Ip);
        (await db.EnquiryOtpChallenges.CountAsync()).Should().Be(0);
    }

    [Fact]
    public async Task StatusFollowUpAndNotes_AreRecordedInTheHistory()
    {
        var (db, service, _) = await Setup(Config(Demo));
        var lead = await service.CreateAsync(new CreateLeadRequest("Asha", "Green Valley School", "9811122233", null, 400, null, "Phone"), "owner@edu.test");

        await service.UpdateAsync(lead.Id, new UpdateLeadRequest("DemoScheduled", "Priya", new DateOnly(2027, 1, 5), false), "owner@edu.test");
        await service.AddNoteAsync(lead.Id, "Demo fixed for Tuesday 11 am", "Call", "owner@edu.test");

        var detail = await service.GetAsync(lead.Id);
        detail!.Lead.Status.Should().Be("DemoScheduled");
        detail.Lead.AssignedTo.Should().Be("Priya");
        detail.Lead.NextFollowUpOn.Should().Be(new DateOnly(2027, 1, 5));
        detail.Activities.Select(a => a.Action).Should().Contain(new[] { "Created", "StatusChange", "Assigned", "FollowUp", "Call" });

        var bad = () => service.UpdateAsync(lead.Id, new UpdateLeadRequest("Maybe", null, null, false), "owner@edu.test");
        await bad.Should().ThrowAsync<InvalidOperationException>();
    }

    [Fact]
    public async Task Stats_CountOverdueAndDueToday_AndIgnoreClosedLeads()
    {
        var (db, service, _) = await Setup(Config(Demo));
        var today = DateOnly.FromDateTime(DateTime.UtcNow);
        db.Leads.AddRange(
            new Lead { ContactName = "a", SchoolName = "A", Phone = "+911", Email = "", NextFollowUpOn = today.AddDays(-2) },
            new Lead { ContactName = "b", SchoolName = "B", Phone = "+912", Email = "", NextFollowUpOn = today },
            new Lead { ContactName = "c", SchoolName = "C", Phone = "+913", Email = "", Status = "Won" },
            new Lead { ContactName = "d", SchoolName = "D", Phone = "+914", Email = "", Status = "Lost", NextFollowUpOn = today.AddDays(-9) });
        await db.SaveChangesAsync();

        var stats = await service.StatsAsync();

        stats.Total.Should().Be(4);
        stats.Open.Should().Be(2);
        stats.Overdue.Should().Be(1);
        stats.DueToday.Should().Be(1);
        stats.Won.Should().Be(1);
    }
}
