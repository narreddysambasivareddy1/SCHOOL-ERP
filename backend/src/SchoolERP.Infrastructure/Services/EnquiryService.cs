using System.Security.Cryptography;
using System.Text.Json;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Configuration;
using SchoolERP.Application.Interfaces;
using SchoolERP.Domain.Entities;
using SchoolERP.Domain.Enums;
using SchoolERP.Infrastructure.Data;
using SchoolERP.Infrastructure.Notifications;
using Microsoft.Extensions.Logging;

namespace SchoolERP.Infrastructure.Services;

public class EnquiryService(AppDbContext db, INotificationService notifications, IConfiguration config, ILogger<EnquiryService> log) : IEnquiryService
{
    public const int OtpTtlMinutes = OtpPolicy.TtlMinutes;

    public async Task<EnquiryOtpRequestResult> RequestOtpAsync(string schoolCode, EnquiryOtpRequest request, string ipAddress, CancellationToken ct = default)
    {
        // Honeypot: real visitors never see or fill this field. Answer as if it worked so bots learn nothing.
        if (!string.IsNullOrWhiteSpace(request.Hp))
            return new EnquiryOtpRequestResult(Guid.NewGuid(), DateTime.UtcNow.AddMinutes(OtpPolicy.TtlMinutes), null);

        var phone = PhoneNumber.Normalize(request.Phone)
            ?? throw new InvalidOperationException("Enter a valid mobile number.");
        if (string.IsNullOrWhiteSpace(request.ParentName)) throw new InvalidOperationException("Parent name is required.");
        if (string.IsNullOrWhiteSpace(request.Message)) throw new InvalidOperationException("Message is required.");
        if (string.IsNullOrWhiteSpace(request.Email) || !IsValidEmail(request.Email))
            throw new InvalidOperationException("Enter a valid email address.");

        var school = await ResolveSchool(schoolCode, ct);

        // Per phone number and per IP address, plus a short pause between resends.
        var now = DateTime.UtcNow;
        var since = now.AddHours(-1);
        var phoneTimes = await db.EnquiryOtpChallenges
            .Where(c => c.SchoolId == school.SchoolId && c.Phone == phone && c.CreatedAt >= since)
            .Select(c => c.CreatedAt).ToListAsync(ct);
        var ipTimes = await db.EnquiryOtpChallenges
            .Where(c => c.SchoolId == school.SchoolId && c.IpAddress == ipAddress && c.CreatedAt >= since)
            .Select(c => c.CreatedAt).ToListAsync(ct);
        var decision = OtpPolicy.Evaluate(phoneTimes, ipTimes, now);
        if (!decision.Allowed)
        {
            var message = decision.Reason == OtpDenyReason.Cooldown
                ? $"Please wait {decision.RetryAfterSeconds} seconds before asking for another code."
                : "Too many verification codes requested. Please try again later.";
            throw new OtpRateLimitException(message, decision.RetryAfterSeconds);
        }

        var kind = ParseKind(request.Kind);
        var otp = OtpCodes.Generate();
        var challenge = new EnquiryOtpChallenge
        {
            TenantId = school.TenantId,
            SchoolId = school.SchoolId,
            Phone = phone,
            IpAddress = ipAddress,
            CodeHash = OtpCodes.Hash(otp),
            ExpiresAt = now.AddMinutes(OtpPolicy.TtlMinutes),
            PayloadJson = JsonSerializer.Serialize(new EnquiryPayload(
                kind, request.ParentName, phone, request.Email, request.StudentName, request.GradeInterested, request.Message))
        };
        db.EnquiryOtpChallenges.Add(challenge);
        await db.SaveChangesAsync(ct);

        // Demo servers only: nothing is sent and the code is shown on the form, so a school demo works without
        // WhatsApp or e-mail keys. Leave Notifications:DemoMode off on a live server.
        if (string.Equals(config["Notifications:DemoMode"], "true", StringComparison.OrdinalIgnoreCase))
        {
            log.LogWarning("Enquiry OTP demo mode is ON: the code is returned to the browser instead of being sent.");
            return new EnquiryOtpRequestResult(challenge.Id, challenge.ExpiresAt, otp, "demo");
        }

        // WhatsApp first; SMS and e-mail only if WhatsApp cannot deliver. The code is never logged or stored.
        var sent = await notifications.SendAsync(new DirectSendRequest(
            school.TenantId, school.SchoolId,
            "Enquiry verification code",
            $"Your verification code is {otp}. It expires in {OtpPolicy.TtlMinutes} minutes. Do not share it with anyone.",
            "enquiry.otp",
            [NotificationChannel.WhatsApp, NotificationChannel.Sms, NotificationChannel.Email],
            phone, request.Email, request.ParentName,
            WhatsAppTemplate: "otp", TemplateParameters: [otp],
            SensitiveBody: true, StopAtFirstSuccess: true), ct);

        if (!sent.Delivered)
        {
            challenge.ConsumedAt = now;
            await db.SaveChangesAsync(ct);
            throw new InvalidOperationException("We could not send the verification code right now. Please try again shortly.");
        }

        return new EnquiryOtpRequestResult(challenge.Id, challenge.ExpiresAt, null, sent.Channel?.ToString());
    }

    public async Task<EnquiryListItem> VerifyOtpAsync(EnquiryVerifyRequest request, string ipAddress, CancellationToken ct = default)
    {
        var challenge = await db.EnquiryOtpChallenges.FirstOrDefaultAsync(c => c.Id == request.ChallengeId, ct);
        // Codes issued for a sales demo request belong to LeadService, never to a school enquiry.
        if (challenge is null || challenge.ConsumedAt is not null || challenge.PayloadJson.Contains("\"isLead\":true"))
            throw new InvalidOperationException("OTP session not found. Request a new code.");
        if (OtpCodes.IsExpired(challenge.ExpiresAt, DateTime.UtcNow))
            throw new InvalidOperationException("OTP expired. Request a new code.");
        if (OtpCodes.AttemptsExhausted(challenge.VerifyAttempts))
            throw new InvalidOperationException("Too many incorrect attempts. Request a new code.");

        challenge.VerifyAttempts++;
        if (!OtpCodes.Verify(request.Otp, challenge.CodeHash))
        {
            await db.SaveChangesAsync(ct);
            throw new InvalidOperationException("Incorrect OTP.");
        }

        var payload = JsonSerializer.Deserialize<EnquiryPayload>(challenge.PayloadJson, JsonOpts)
            ?? throw new InvalidOperationException("Enquiry payload missing.");

        challenge.ConsumedAt = DateTime.UtcNow;
        var enquiry = new Enquiry
        {
            TenantId = challenge.TenantId,
            SchoolId = challenge.SchoolId,
            Kind = payload.Kind,
            Status = EnquiryStatus.New,
            ParentName = payload.ParentName,
            Phone = payload.Phone,
            Email = payload.Email,
            StudentName = payload.StudentName,
            GradeInterested = payload.GradeInterested,
            Message = payload.Message,
            Source = "Website",
            VerifiedAt = DateTime.UtcNow
        };
        enquiry.Activities.Add(new EnquiryActivity
        {
            TenantId = challenge.TenantId,
            ActorName = "OTP verification",
            Action = "Verified",
            NewStatus = nameof(EnquiryStatus.New),
            Note = $"Verified from IP {ipAddress}"
        });
        db.Enquiries.Add(enquiry);
        await db.SaveChangesAsync(ct);

        await AlertStaffAsync(enquiry, ct);
        return await MapItem(enquiry.Id, ct);
    }

    public async Task<IReadOnlyList<EnquiryListItem>> ListAsync(Guid schoolId, Guid tenantId, string? status, string? kind, CancellationToken ct = default)
    {
        var q = db.Enquiries.Where(e => e.SchoolId == schoolId && e.TenantId == tenantId);
        var statusKey = (status ?? "").Replace("Verified/New", "New", StringComparison.OrdinalIgnoreCase).Replace(" ", "");
        if (!string.IsNullOrWhiteSpace(statusKey) && Enum.TryParse<EnquiryStatus>(statusKey, true, out var st)
            && st != EnquiryStatus.Unverified)
            q = q.Where(e => e.Status == st);
        if (!string.IsNullOrWhiteSpace(kind) && Enum.TryParse<EnquiryKind>(kind, true, out var k))
            q = q.Where(e => e.Kind == k);

        var rows = await q.Include(e => e.AssignedTo).OrderByDescending(e => e.CreatedAt).Take(200).ToListAsync(ct);
        return rows.Select(Map).ToList();
    }

    public async Task<EnquiryDetail?> GetAsync(Guid schoolId, Guid tenantId, Guid enquiryId, CancellationToken ct = default)
    {
        var enquiry = await db.Enquiries.Include(e => e.AssignedTo)
            .FirstOrDefaultAsync(e => e.Id == enquiryId && e.SchoolId == schoolId && e.TenantId == tenantId, ct);
        if (enquiry is null) return null;
        var acts = await db.EnquiryActivities.Where(a => a.EnquiryId == enquiryId)
            .OrderByDescending(a => a.CreatedAt)
            .Select(a => new EnquiryActivityDto(a.Id, a.ActorName, a.Action, a.Note, a.OldStatus, a.NewStatus, a.CreatedAt))
            .ToListAsync(ct);
        return new EnquiryDetail(Map(enquiry), acts);
    }

    public async Task<EnquiryListItem> AssignAsync(Guid schoolId, Guid tenantId, Guid enquiryId, Guid assignedToUserId, Guid actorId, string actorName, CancellationToken ct = default)
    {
        var enquiry = await Require(schoolId, tenantId, enquiryId, ct);
        var user = await db.Users.FirstOrDefaultAsync(u => u.Id == assignedToUserId && u.TenantId == tenantId, ct)
            ?? throw new InvalidOperationException("Staff member not found.");
        enquiry.AssignedToUserId = user.Id;
        db.EnquiryActivities.Add(new EnquiryActivity
        {
            TenantId = tenantId, EnquiryId = enquiry.Id, ActorUserId = actorId, ActorName = actorName,
            Action = "Assigned", Note = $"Assigned to {user.FirstName} {user.LastName}"
        });
        await db.SaveChangesAsync(ct);
        return await MapItem(enquiry.Id, ct);
    }

    public async Task<EnquiryListItem> UpdateStatusAsync(Guid schoolId, Guid tenantId, Guid enquiryId, string status, DateOnly? followUpOn, Guid actorId, string actorName, CancellationToken ct = default)
    {
        var enquiry = await Require(schoolId, tenantId, enquiryId, ct);
        var statusKey = (status ?? "").Replace("Verified/New", "New", StringComparison.OrdinalIgnoreCase).Replace(" ", "");
        if (!Enum.TryParse<EnquiryStatus>(statusKey, true, out var next) || next is EnquiryStatus.Unverified)
            throw new InvalidOperationException("Invalid enquiry status.");
        var old = enquiry.Status.ToString();
        enquiry.Status = next;
        enquiry.FollowUpOn = followUpOn ?? enquiry.FollowUpOn;
        db.EnquiryActivities.Add(new EnquiryActivity
        {
            TenantId = tenantId, EnquiryId = enquiry.Id, ActorUserId = actorId, ActorName = actorName,
            Action = "StatusChange", OldStatus = old, NewStatus = next.ToString()
        });
        await db.SaveChangesAsync(ct);
        return await MapItem(enquiry.Id, ct);
    }

    public async Task AddNoteAsync(Guid schoolId, Guid tenantId, Guid enquiryId, string note, string action, Guid actorId, string actorName, CancellationToken ct = default)
    {
        if (string.IsNullOrWhiteSpace(note)) throw new InvalidOperationException("Note is required.");
        var enquiry = await Require(schoolId, tenantId, enquiryId, ct);
        db.EnquiryActivities.Add(new EnquiryActivity
        {
            TenantId = tenantId, EnquiryId = enquiry.Id, ActorUserId = actorId, ActorName = actorName,
            Action = string.IsNullOrWhiteSpace(action) ? "Call" : action, Note = note.Trim()
        });
        await db.SaveChangesAsync(ct);
    }

    private async Task AlertStaffAsync(Enquiry enquiry, CancellationToken ct)
    {
        var staff = await db.Users.Where(u => u.TenantId == enquiry.TenantId && u.IsActive)
            .Select(u => new
            {
                u.Id, u.Email, u.FirstName, u.LastName,
                roles = u.UserRoles.Select(r => r.Role!.Name)
            })
            .ToListAsync(ct);
        var desk = staff.Where(u => u.roles.Any(r => r is "FrontOffice" or "SchoolAdmin" or "AdmissionOfficer")).ToList();
        var recipients = desk.Select(u => new NotificationRecipient(u.Id.ToString(), u.Email, null, $"{u.FirstName} {u.LastName}")).ToList();
        if (recipients.Count > 0)
        {
            await notifications.DispatchAsync(new NotificationDispatchRequest(
                enquiry.TenantId, enquiry.SchoolId,
                $"New {enquiry.Kind} enquiry",
                $"{enquiry.ParentName} ({enquiry.Phone}) — {enquiry.Message}",
                [NotificationChannel.WebPush, NotificationChannel.InApp],
                recipients, "enquiry.verified"), ct);
        }

        await NotifyOwnerAsync(enquiry, ct);
    }

    /// <summary>
    /// Sends the verified enquiry to the owner / authorised person on WhatsApp and e-mail.
    /// Numbers come from settings (Notifications__OwnerPhone, Notifications__OwnerEmail), so they can be changed
    /// after going live without code changes. A delivery problem never stops the enquiry from being saved.
    /// </summary>
    private async Task NotifyOwnerAsync(Enquiry enquiry, CancellationToken ct)
    {
        var ownerPhone = PhoneNumber.Normalize(config["Notifications:OwnerPhone"]);
        var ownerEmail = config["Notifications:OwnerEmail"];
        if (ownerPhone is null && string.IsNullOrWhiteSpace(ownerEmail)) return;

        var text = $"New verified {enquiry.Kind} enquiry\n"
                   + $"Parent: {enquiry.ParentName}\nPhone: {enquiry.Phone}\nEmail: {enquiry.Email}\n"
                   + (string.IsNullOrWhiteSpace(enquiry.StudentName) ? "" : $"Student: {enquiry.StudentName}\n")
                   + (string.IsNullOrWhiteSpace(enquiry.GradeInterested) ? "" : $"Class: {enquiry.GradeInterested}\n")
                   + $"Message: {enquiry.Message}";
        try
        {
            await notifications.SendAsync(new DirectSendRequest(
                enquiry.TenantId, enquiry.SchoolId,
                $"New {enquiry.Kind} enquiry from {enquiry.ParentName}", text, "enquiry.owner",
                [NotificationChannel.WhatsApp, NotificationChannel.Email],
                ownerPhone, ownerEmail, "Owner",
                WhatsAppTemplate: "enquiry_alert",
                TemplateParameters: [enquiry.ParentName, enquiry.Phone, enquiry.Kind.ToString()]), ct);
        }
        catch (Exception ex) when (ex is not OperationCanceledException)
        {
            log.LogWarning("Owner notification failed: {Error}", ex.GetType().Name);
        }
    }

    private async Task<Enquiry> Require(Guid schoolId, Guid tenantId, Guid enquiryId, CancellationToken ct) =>
        await db.Enquiries.FirstOrDefaultAsync(e => e.Id == enquiryId && e.SchoolId == schoolId && e.TenantId == tenantId, ct)
        ?? throw new InvalidOperationException("Enquiry not found.");

    private async Task<EnquiryListItem> MapItem(Guid id, CancellationToken ct)
    {
        var e = await db.Enquiries.Include(x => x.AssignedTo).FirstAsync(x => x.Id == id, ct);
        return Map(e);
    }

    private static EnquiryListItem Map(Enquiry e) => new(
        e.Id, e.TenantId, e.SchoolId, e.Kind.ToString(), e.Status == EnquiryStatus.New ? "Verified/New" : e.Status.ToString(),
        e.ParentName, e.Phone, e.Email, e.StudentName, e.GradeInterested, e.Message, e.Source,
        e.AssignedToUserId, e.AssignedTo is null ? null : $"{e.AssignedTo.FirstName} {e.AssignedTo.LastName}",
        e.FollowUpOn, e.VerifiedAt, e.CreatedAt);

    private async Task<(Guid TenantId, Guid SchoolId)> ResolveSchool(string schoolCode, CancellationToken ct)
    {
        var slug = (schoolCode ?? "").Trim().ToLowerInvariant();
        var tenant = await db.Tenants.AsNoTracking().FirstOrDefaultAsync(t => t.Slug == slug && t.IsActive, ct)
            ?? throw new InvalidOperationException("School code not found.");
        var school = await db.Schools.AsNoTracking().FirstOrDefaultAsync(s => s.TenantId == tenant.Id, ct)
            ?? throw new InvalidOperationException("School not found.");
        return (tenant.Id, school.Id);
    }

    private static EnquiryKind ParseKind(string? kind)
    {
        var k = (kind ?? "").Trim();
        if (k.Contains("Fee", StringComparison.OrdinalIgnoreCase)) return EnquiryKind.Fees;
        if (k.Contains("General", StringComparison.OrdinalIgnoreCase) || k.Contains("Transport", StringComparison.OrdinalIgnoreCase))
            return EnquiryKind.General;
        return EnquiryKind.Admission;
    }

    private static bool IsValidEmail(string email)
    {
        try
        {
            var addr = new System.Net.Mail.MailAddress(email.Trim());
            return addr.Address.Equals(email.Trim(), StringComparison.OrdinalIgnoreCase)
                   && email.Contains('.') && !email.Contains(' ');
        }
        catch
        {
            return false;
        }
    }

    private static readonly JsonSerializerOptions JsonOpts = new() { PropertyNameCaseInsensitive = true };

    private sealed record EnquiryPayload(EnquiryKind Kind, string ParentName, string Phone, string? Email, string? StudentName, string? GradeInterested, string Message);
}
