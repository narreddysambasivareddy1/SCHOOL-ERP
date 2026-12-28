using System.Net;
using System.Text.Json;
using System.Text.RegularExpressions;
using FluentAssertions;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.Logging.Abstractions;
using SchoolERP.Application.Interfaces;
using SchoolERP.Domain.Entities;
using SchoolERP.Domain.Enums;
using SchoolERP.Infrastructure.Data;
using SchoolERP.Infrastructure.Notifications;
using SchoolERP.Infrastructure.Services;
using Xunit;

namespace SchoolERP.Tests.Unit;

public class OtpCodeTests
{
    [Fact]
    public void Generate_ReturnsSixDigits_AndVaries()
    {
        var codes = Enumerable.Range(0, 200).Select(_ => OtpCodes.Generate()).ToList();
        codes.Should().OnlyContain(c => Regex.IsMatch(c, @"^\d{6}$"));
        codes.Distinct().Count().Should().BeGreaterThan(100);
    }

    [Fact]
    public void Hash_DoesNotContainTheCode_AndVerifiesOnlyTheRightOne()
    {
        var hash = OtpCodes.Hash("123456");
        hash.Should().NotContain("123456");
        OtpCodes.Verify("123456", hash).Should().BeTrue();
        OtpCodes.Verify(" 123456 ", hash).Should().BeTrue();
        OtpCodes.Verify("654321", hash).Should().BeFalse();
    }

    [Theory]
    [InlineData("12345")]
    [InlineData("1234567")]
    [InlineData("12345a")]
    [InlineData("")]
    [InlineData(null)]
    public void Verify_RejectsAnythingThatIsNotSixDigits(string? submitted)
    {
        OtpCodes.Verify(submitted, OtpCodes.Hash("123456")).Should().BeFalse();
    }

    [Fact]
    public void Expiry_IsFiveMinutes_AndExpiredAtTheDeadline()
    {
        OtpPolicy.TtlMinutes.Should().Be(5);
        var now = new DateTime(2026, 12, 27, 12, 0, 0, DateTimeKind.Utc);
        OtpCodes.IsExpired(now.AddSeconds(1), now).Should().BeFalse();
        OtpCodes.IsExpired(now, now).Should().BeTrue();
        OtpCodes.IsExpired(now.AddMinutes(-1), now).Should().BeTrue();
    }

    [Fact]
    public void Attempts_AreLimitedToFive()
    {
        OtpPolicy.MaxVerifyAttempts.Should().Be(5);
        OtpCodes.AttemptsExhausted(4).Should().BeFalse();
        OtpCodes.AttemptsExhausted(5).Should().BeTrue();
    }
}

public class OtpPolicyTests
{
    private static readonly DateTime Now = new(2026, 12, 27, 12, 0, 0, DateTimeKind.Utc);

    [Fact]
    public void NoHistory_IsAllowed()
    {
        OtpPolicy.Evaluate([], [], Now).Allowed.Should().BeTrue();
    }

    [Fact]
    public void ResendWithinThirtySeconds_IsBlocked_AndTellsHowLongToWait()
    {
        var decision = OtpPolicy.Evaluate([Now.AddSeconds(-10)], [], Now);
        decision.Allowed.Should().BeFalse();
        decision.Reason.Should().Be(OtpDenyReason.Cooldown);
        decision.RetryAfterSeconds.Should().Be(20);
    }

    [Fact]
    public void ResendAfterThirtySeconds_IsAllowed()
    {
        OtpPolicy.Evaluate([Now.AddSeconds(-31)], [], Now).Allowed.Should().BeTrue();
    }

    [Fact]
    public void ThreeCodesInAnHour_BlocksTheFourth_UntilTheOldestLeavesTheWindow()
    {
        var times = new[] { Now.AddMinutes(-40), Now.AddMinutes(-20), Now.AddMinutes(-1) };
        var decision = OtpPolicy.Evaluate(times, [], Now);
        decision.Allowed.Should().BeFalse();
        decision.Reason.Should().Be(OtpDenyReason.PhoneLimit);
        decision.RetryAfterSeconds.Should().Be(20 * 60);
    }

    [Fact]
    public void RequestsOlderThanAnHour_AreIgnored()
    {
        var times = new[] { Now.AddHours(-2), Now.AddMinutes(-90), Now.AddMinutes(-70) };
        OtpPolicy.Evaluate(times, times, Now).Allowed.Should().BeTrue();
    }

    [Fact]
    public void TenCodesFromOneIp_BlocksTheNext_EvenForANewPhone()
    {
        var ipTimes = Enumerable.Range(1, 10).Select(i => Now.AddMinutes(-5 * i)).ToList();
        var decision = OtpPolicy.Evaluate([], ipTimes, Now);
        decision.Allowed.Should().BeFalse();
        decision.Reason.Should().Be(OtpDenyReason.IpLimit);
        decision.RetryAfterSeconds.Should().Be(10 * 60);
    }
}

public class PhoneNumberTests
{
    [Theory]
    [InlineData("9876543210", "+919876543210")]
    [InlineData("98765 43210", "+919876543210")]
    [InlineData("+91 98765-43210", "+919876543210")]
    [InlineData("09876543210", "+919876543210")]
    [InlineData("919876543210", "+919876543210")]
    [InlineData("0091 9876543210", "+919876543210")]
    [InlineData("+14155552671", "+14155552671")]
    public void Normalize_GivesE164(string input, string expected)
    {
        PhoneNumber.Normalize(input).Should().Be(expected);
    }

    [Theory]
    [InlineData("12345")]
    [InlineData("5876543210")]
    [InlineData("+91 1234567890")]
    [InlineData("abc")]
    [InlineData("")]
    [InlineData(null)]
    public void Normalize_RejectsInvalidNumbers(string? input)
    {
        PhoneNumber.Normalize(input).Should().BeNull();
    }

    [Fact]
    public void MaskAddress_HidesTheMiddle()
    {
        PhoneNumber.MaskAddress("+919876543210").Should().Be("+91******3210");
        PhoneNumber.MaskAddress("asha@example.com").Should().Be("a***@example.com");
        PhoneNumber.MaskAddress("12345").Should().Be("***");
        PhoneNumber.MaskAddress(null).Should().BeEmpty();
    }
}

internal sealed class FakeHandler(Func<HttpRequestMessage, HttpResponseMessage> reply) : HttpMessageHandler
{
    public string? LastBody { get; private set; }
    public HttpRequestMessage? LastRequest { get; private set; }

    protected override async Task<HttpResponseMessage> SendAsync(HttpRequestMessage request, CancellationToken cancellationToken)
    {
        LastBody = request.Content is null ? null : await request.Content.ReadAsStringAsync(cancellationToken);
        LastRequest = request;
        return reply(request);
    }
}

public class WhatsAppChannelTests
{
    private static IConfiguration Config(params (string Key, string Value)[] values) =>
        new ConfigurationBuilder().AddInMemoryCollection(values.ToDictionary(v => v.Key, v => (string?)v.Value)).Build();

    private static HttpResponseMessage Json(HttpStatusCode code, string json) =>
        new(code) { Content = new StringContent(json, System.Text.Encoding.UTF8, "application/json") };

    private static WhatsAppChannel Channel(IConfiguration config, FakeHandler handler) =>
        new(config, NullLogger<WhatsAppChannel>.Instance, new HttpClient(handler));

    [Fact]
    public async Task NotConfigured_FailsWithoutCallingOut()
    {
        var handler = new FakeHandler(_ => Json(HttpStatusCode.OK, "{}"));
        var channel = Channel(Config(), handler);
        channel.IsConfigured.Should().BeFalse();
        (await channel.SendAsync(new ChannelMessage("+919876543210", "hi"))).Success.Should().BeFalse();
        handler.LastRequest.Should().BeNull();
    }

    [Fact]
    public async Task TestNumberMode_SendsPlainText_WithBearerToken()
    {
        var handler = new FakeHandler(_ => Json(HttpStatusCode.OK, "{\"messages\":[{\"id\":\"wamid.1\"}]}"));
        var channel = Channel(Config(
            ("Notifications:WhatsApp:AccessToken", "tok"), ("Notifications:WhatsApp:PhoneNumberId", "123"),
            ("Notifications:WhatsApp:BaseUrl", "https://graph.test")), handler);

        var result = await channel.SendAsync(new ChannelMessage("+919876543210", "Your code is 111111"));

        result.Success.Should().BeTrue();
        result.ProviderMessageId.Should().Be("wamid.1");
        handler.LastRequest!.RequestUri!.ToString().Should().Be("https://graph.test/v21.0/123/messages");
        handler.LastRequest.Headers.Authorization!.Parameter.Should().Be("tok");
        using var body = JsonDocument.Parse(handler.LastBody!);
        body.RootElement.GetProperty("type").GetString().Should().Be("text");
        body.RootElement.GetProperty("to").GetString().Should().Be("919876543210");
        body.RootElement.GetProperty("text").GetProperty("body").GetString().Should().Contain("111111");
    }

    [Fact]
    public async Task LiveMode_SendsTheApprovedTemplate_WithCodeInBodyAndButton()
    {
        var handler = new FakeHandler(_ => Json(HttpStatusCode.OK, "{\"messages\":[{\"id\":\"wamid.2\"}]}"));
        var channel = Channel(Config(
            ("Notifications:WhatsApp:AccessToken", "tok"), ("Notifications:WhatsApp:PhoneNumberId", "123"),
            ("Notifications:WhatsApp:UseTemplates", "true"), ("Notifications:WhatsApp:OtpButton", "true"),
            ("Notifications:WhatsApp:Templates:otp", "verify_code")), handler);

        var result = await channel.SendAsync(new ChannelMessage("+919876543210", "text", TemplateName: "otp", TemplateParameters: ["222222"]));

        result.Success.Should().BeTrue();
        using var body = JsonDocument.Parse(handler.LastBody!);
        body.RootElement.GetProperty("type").GetString().Should().Be("template");
        var template = body.RootElement.GetProperty("template");
        template.GetProperty("name").GetString().Should().Be("verify_code");
        template.GetProperty("components").GetArrayLength().Should().Be(2);
    }

    [Fact]
    public async Task LiveMode_WithoutAMappedTemplate_FailsInsteadOfSendingFreeText()
    {
        var handler = new FakeHandler(_ => Json(HttpStatusCode.OK, "{}"));
        var channel = Channel(Config(
            ("Notifications:WhatsApp:AccessToken", "tok"), ("Notifications:WhatsApp:PhoneNumberId", "123"),
            ("Notifications:WhatsApp:UseTemplates", "true")), handler);

        var result = await channel.SendAsync(new ChannelMessage("+919876543210", "text", TemplateName: "otp"));

        result.Success.Should().BeFalse();
        handler.LastRequest.Should().BeNull();
    }

    [Fact]
    public async Task ProviderError_IsReturnedAsAFailure_NotAnException()
    {
        var handler = new FakeHandler(_ => Json(HttpStatusCode.BadRequest, "{\"error\":{\"message\":\"Recipient phone number not in allowed list\"}}"));
        var channel = Channel(Config(("Notifications:WhatsApp:AccessToken", "tok"), ("Notifications:WhatsApp:PhoneNumberId", "123")), handler);

        var result = await channel.SendAsync(new ChannelMessage("+919876543210", "hi"));

        result.Success.Should().BeFalse();
        result.Error.Should().Contain("not in allowed list");
        result.Error.Should().NotContain("tok");
    }

    [Fact]
    public async Task NetworkFailure_IsReturnedAsAFailure()
    {
        var handler = new FakeHandler(_ => throw new HttpRequestException("boom"));
        var channel = Channel(Config(("Notifications:WhatsApp:AccessToken", "tok"), ("Notifications:WhatsApp:PhoneNumberId", "123")), handler);

        (await channel.SendAsync(new ChannelMessage("+919876543210", "hi"))).Success.Should().BeFalse();
    }
}

internal sealed class FakeChannel(NotificationChannel kind, bool configured = true, bool succeeds = true) : INotificationChannel
{
    public List<ChannelMessage> Sent { get; } = [];
    public NotificationChannel Channel => kind;
    public bool IsConfigured => configured;

    public Task<ChannelResult> SendAsync(ChannelMessage message, CancellationToken ct = default)
    {
        Sent.Add(message);
        return Task.FromResult(succeeds ? ChannelResult.Ok("id-" + Sent.Count) : ChannelResult.Fail("provider down"));
    }
}

public class EnquiryOtpFlowTests
{
    private const string Ip = "203.0.113.5";

    private static IConfiguration Config(params (string Key, string Value)[] values) =>
        new ConfigurationBuilder().AddInMemoryCollection(values.ToDictionary(v => v.Key, v => (string?)v.Value)).Build();

    private static AppDbContext NewDb() =>
        new(new DbContextOptionsBuilder<AppDbContext>().UseInMemoryDatabase(Guid.NewGuid().ToString()).Options);

    private static async Task<(AppDbContext Db, EnquiryService Service)> Setup(IConfiguration config, params INotificationChannel[] channels)
    {
        var db = NewDb();
        var tenant = Guid.NewGuid();
        db.Tenants.Add(new Tenant { Id = tenant, Name = "T", Slug = "demo" });
        db.Schools.Add(new School { Id = Guid.NewGuid(), TenantId = tenant, Name = "S" });
        await db.SaveChangesAsync();
        var notifications = new NotificationService(db, config, NullLogger<NotificationService>.Instance, channels);
        return (db, new EnquiryService(db, notifications, config, NullLogger<EnquiryService>.Instance));
    }

    private static EnquiryOtpRequest Request(string phone = "98765 43210", string? hp = null) =>
        new("Admission", "Meera Rao", phone, "meera@example.com", "Asha", "Grade 1", "Please call me", hp);

    private static string CodeFrom(FakeChannel channel) => Regex.Match(channel.Sent.Last().Text, @"\b\d{6}\b").Value;

    private static readonly (string, string) RealSend = ("Notifications:RealSend", "true");

    [Fact]
    public async Task DemoMode_ReturnsTheCodeOnScreen_SendsNothing_AndStillVerifies()
    {
        var whatsapp = new FakeChannel(NotificationChannel.WhatsApp);
        var (db, service) = await Setup(Config(("Notifications:DemoMode", "true"), RealSend), whatsapp);

        var result = await service.RequestOtpAsync("demo", Request(), Ip);

        result.Channel.Should().Be("demo");
        result.SandboxOtp.Should().MatchRegex(@"^\d{6}$");
        whatsapp.Sent.Should().BeEmpty();
        (await db.EnquiryOtpChallenges.SingleAsync()).CodeHash.Should().NotContain(result.SandboxOtp!);

        var item = await service.VerifyOtpAsync(new EnquiryVerifyRequest(result.ChallengeId, result.SandboxOtp!), Ip);
        item.Should().NotBeNull();
    }

    [Fact]
    public async Task WithoutDemoMode_TheCodeIsNeverReturnedToTheBrowser()
    {
        var whatsapp = new FakeChannel(NotificationChannel.WhatsApp);
        var (_, service) = await Setup(Config(RealSend), whatsapp);

        var result = await service.RequestOtpAsync("demo", Request(), Ip);

        result.SandboxOtp.Should().BeNull();
    }

    [Fact]
    public async Task Request_SendsOverWhatsApp_StoresOnlyAHash_AndNeverLogsTheCode()
    {
        var whatsapp = new FakeChannel(NotificationChannel.WhatsApp);
        var (db, service) = await Setup(Config(RealSend), whatsapp);

        var result = await service.RequestOtpAsync("demo", Request(), Ip);

        result.Channel.Should().Be("WhatsApp");
        var code = CodeFrom(whatsapp);
        code.Should().MatchRegex(@"^\d{6}$");
        whatsapp.Sent.Single().Recipient.Should().Be("+919876543210");

        var challenge = await db.EnquiryOtpChallenges.SingleAsync();
        challenge.CodeHash.Should().NotContain(code);
        (challenge.ExpiresAt - DateTime.UtcNow).TotalMinutes.Should().BeInRange(4.5, 5.1);

        var logs = await db.NotificationMessages.ToListAsync();
        logs.Should().ContainSingle();
        logs[0].Status.Should().Be("Sent");
        logs[0].Body.Should().Be("[hidden]");
        logs.Select(l => l.Body + l.RecipientRef + l.ErrorDetails + l.Title).Should().OnlyContain(t => !t.Contains(code));
        logs[0].RecipientRef.Should().Contain("+91******3210").And.NotContain("9876543210");
    }

    [Fact]
    public async Task Enquiry_IsOnlySavedAfterTheCorrectCode_AndTheCodeWorksOnce()
    {
        var whatsapp = new FakeChannel(NotificationChannel.WhatsApp);
        var (db, service) = await Setup(Config(RealSend), whatsapp);

        var result = await service.RequestOtpAsync("demo", Request(), Ip);
        (await db.Enquiries.CountAsync()).Should().Be(0);

        var verified = await service.VerifyOtpAsync(new EnquiryVerifyRequest(result.ChallengeId, CodeFrom(whatsapp)), Ip);

        verified.Phone.Should().Be("+919876543210");
        (await db.Enquiries.SingleAsync()).VerifiedAt.Should().BeAfter(DateTime.UtcNow.AddMinutes(-1));

        var again = () => service.VerifyOtpAsync(new EnquiryVerifyRequest(result.ChallengeId, CodeFrom(whatsapp)), Ip);
        await again.Should().ThrowAsync<InvalidOperationException>().WithMessage("*not found*");
    }

    [Fact]
    public async Task FiveWrongCodes_LockTheChallenge_EvenForTheRightCode()
    {
        var whatsapp = new FakeChannel(NotificationChannel.WhatsApp);
        var (db, service) = await Setup(Config(RealSend), whatsapp);
        var result = await service.RequestOtpAsync("demo", Request(), Ip);
        var right = CodeFrom(whatsapp);
        var wrong = right == "000000" ? "111111" : "000000";

        for (var i = 0; i < 5; i++)
        {
            var attempt = () => service.VerifyOtpAsync(new EnquiryVerifyRequest(result.ChallengeId, wrong), Ip);
            await attempt.Should().ThrowAsync<InvalidOperationException>().WithMessage("Incorrect OTP.");
        }

        var locked = () => service.VerifyOtpAsync(new EnquiryVerifyRequest(result.ChallengeId, right), Ip);
        await locked.Should().ThrowAsync<InvalidOperationException>().WithMessage("*Too many incorrect attempts*");
        (await db.Enquiries.CountAsync()).Should().Be(0);
    }

    [Fact]
    public async Task AskingAgainWithinThirtySeconds_IsRateLimited()
    {
        var whatsapp = new FakeChannel(NotificationChannel.WhatsApp);
        var (_, service) = await Setup(Config(RealSend), whatsapp);
        await service.RequestOtpAsync("demo", Request(), Ip);

        var again = () => service.RequestOtpAsync("demo", Request(), Ip);

        var thrown = (await again.Should().ThrowAsync<OtpRateLimitException>()).Which;
        thrown.RetryAfterSeconds.Should().BeInRange(1, OtpPolicy.ResendCooldownSeconds);
        whatsapp.Sent.Should().HaveCount(1);
    }

    [Fact]
    public async Task FilledHoneypot_SendsNothingAndStoresNothing()
    {
        var whatsapp = new FakeChannel(NotificationChannel.WhatsApp);
        var (db, service) = await Setup(Config(RealSend), whatsapp);

        var result = await service.RequestOtpAsync("demo", Request(hp: "http://spam.example"), Ip);

        result.ChallengeId.Should().NotBeEmpty();
        whatsapp.Sent.Should().BeEmpty();
        (await db.EnquiryOtpChallenges.CountAsync()).Should().Be(0);
    }

    [Fact]
    public async Task InvalidPhone_IsRejected()
    {
        var (_, service) = await Setup(Config(RealSend), new FakeChannel(NotificationChannel.WhatsApp));
        var bad = () => service.RequestOtpAsync("demo", Request(phone: "12345"), Ip);
        await bad.Should().ThrowAsync<InvalidOperationException>().WithMessage("*valid mobile*");
    }

    [Fact]
    public async Task WhenRealSendIsOff_NothingIsSent_AndTheVisitorIsTold()
    {
        var whatsapp = new FakeChannel(NotificationChannel.WhatsApp);
        var (db, service) = await Setup(Config(), whatsapp);

        var attempt = () => service.RequestOtpAsync("demo", Request(), Ip);

        await attempt.Should().ThrowAsync<InvalidOperationException>().WithMessage("*could not send*");
        whatsapp.Sent.Should().BeEmpty();
        (await db.NotificationMessages.Select(m => m.Status).ToListAsync()).Should().OnlyContain(s => s == "Skipped");
    }

    [Fact]
    public async Task WhenWhatsAppFails_FallsBackToEmail()
    {
        var whatsapp = new FakeChannel(NotificationChannel.WhatsApp, succeeds: false);
        var email = new FakeChannel(NotificationChannel.Email);
        var (db, service) = await Setup(Config(RealSend), whatsapp, email);

        var result = await service.RequestOtpAsync("demo", Request(), Ip);

        result.Channel.Should().Be("Email");
        email.Sent.Single().Recipient.Should().Be("meera@example.com");
        // WhatsApp failed, SMS has no channel registered here, e-mail delivered.
        (await db.NotificationMessages.Select(m => m.Status).ToListAsync()).Should().BeEquivalentTo(new[] { "Failed", "Skipped", "Sent" });
    }

    [Fact]
    public async Task AfterVerification_TheOwnerGetsWhatsAppAndEmail()
    {
        var whatsapp = new FakeChannel(NotificationChannel.WhatsApp);
        var email = new FakeChannel(NotificationChannel.Email);
        var (_, service) = await Setup(Config(RealSend,
            ("Notifications:OwnerPhone", "99999 88888"), ("Notifications:OwnerEmail", "owner@example.com")), whatsapp, email);

        var result = await service.RequestOtpAsync("demo", Request(), Ip);
        var code = CodeFrom(whatsapp);
        whatsapp.Sent.Clear();
        email.Sent.Clear();

        await service.VerifyOtpAsync(new EnquiryVerifyRequest(result.ChallengeId, code), Ip);

        whatsapp.Sent.Single().Recipient.Should().Be("+919999988888");
        whatsapp.Sent.Single().Text.Should().Contain("New verified").And.Contain("Meera Rao");
        email.Sent.Single().Recipient.Should().Be("owner@example.com");
    }
}
