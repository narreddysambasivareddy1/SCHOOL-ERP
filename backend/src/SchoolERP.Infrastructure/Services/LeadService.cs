using System.Text.Json;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.Logging;
using SchoolERP.Application.Interfaces;
using SchoolERP.Domain.Entities;
using SchoolERP.Domain.Enums;
using SchoolERP.Infrastructure.Data;
using SchoolERP.Infrastructure.Notifications;

namespace SchoolERP.Infrastructure.Services;

public record DemoRequestOtp(string ContactName, string SchoolName, string Phone, string Email, int? StudentCount, string? Notes, string? Hp);
public record DemoRequestVerify(Guid ChallengeId, string Otp);
public record LeadDto(Guid Id, string ContactName, string SchoolName, string Phone, string Email, int? StudentCount, string? Notes,
    string Source, string Status, string? AssignedTo, DateOnly? NextFollowUpOn, DateTime? VerifiedAt, DateTime? LastContactedAt, DateTime CreatedAt);
public record LeadActivityDto(Guid Id, string ActorName, string Action, string? Note, string? OldStatus, string? NewStatus, DateTime CreatedAt);
public record LeadDetailDto(LeadDto Lead, IReadOnlyList<LeadActivityDto> Activities);
public record LeadStatsDto(int Total, int NewThisWeek, int Open, int DueToday, int Overdue, int Won, IReadOnlyDictionary<string, int> ByStatus);
public record CreateLeadRequest(string ContactName, string SchoolName, string Phone, string? Email, int? StudentCount, string? Notes, string? Source);
public record UpdateLeadRequest(string? Status, string? AssignedTo, DateOnly? NextFollowUpOn, bool ClearFollowUp);

/// <summary>
/// Sales leads for the platform owner. Demo requests from the public sales site arrive here after the visitor's
/// mobile number is verified. The one-time code reuses the existing OTP table, the host school only supplies a
/// tenant for the delivery log, and nothing in a school's own enquiry list is touched.
/// </summary>
public class LeadService(AppDbContext db, INotificationService notifications, IConfiguration config, ILogger<LeadService> log)
{
    public static readonly string[] Statuses = ["New", "Contacted", "DemoScheduled", "DemoDone", "Won", "Lost"];
    private static readonly string[] Sources = ["Website", "Phone", "Referral", "Other"];
    private static readonly JsonSerializerOptions Json = new(JsonSerializerDefaults.Web);

    private sealed record LeadPayload(bool IsLead, string ContactName, string SchoolName, string Phone, string Email, int? StudentCount, string? Notes);

    // ---------- public intake ----------

    public async Task<EnquiryOtpRequestResult> RequestOtpAsync(DemoRequestOtp request, string ipAddress, CancellationToken ct = default)
    {
        if (!string.IsNullOrWhiteSpace(request.Hp))
            return new EnquiryOtpRequestResult(Guid.NewGuid(), DateTime.UtcNow.AddMinutes(OtpPolicy.TtlMinutes), null);

        var phone = PhoneNumber.Normalize(request.Phone) ?? throw new InvalidOperationException("Enter a valid mobile number.");
        if (string.IsNullOrWhiteSpace(request.ContactName)) throw new InvalidOperationException("Your name is required.");
        if (string.IsNullOrWhiteSpace(request.SchoolName)) throw new InvalidOperationException("School name is required.");
        if (string.IsNullOrWhiteSpace(request.Email) || !IsValidEmail(request.Email))
            throw new InvalidOperationException("Enter a valid email address.");
        if (request.StudentCount is < 0 or > 200000) throw new InvalidOperationException("Enter a realistic number of students.");

        var host = await ResolveHostAsync(ct);
        var now = DateTime.UtcNow;
        var since = now.AddHours(-1);
        var phoneTimes = await db.EnquiryOtpChallenges
            .Where(c => c.SchoolId == host.SchoolId && c.Phone == phone && c.CreatedAt >= since)
            .Select(c => c.CreatedAt).ToListAsync(ct);
        var ipTimes = await db.EnquiryOtpChallenges
            .Where(c => c.SchoolId == host.SchoolId && c.IpAddress == ipAddress && c.CreatedAt >= since)
            .Select(c => c.CreatedAt).ToListAsync(ct);
        var decision = OtpPolicy.Evaluate(phoneTimes, ipTimes, now);
        if (!decision.Allowed)
        {
            var message = decision.Reason == OtpDenyReason.Cooldown
                ? $"Please wait {decision.RetryAfterSeconds} seconds before asking for another code."
                : "Too many verification codes requested. Please try again later.";
            throw new OtpRateLimitException(message, decision.RetryAfterSeconds);
        }

        var otp = OtpCodes.Generate();
        var challenge = new EnquiryOtpChallenge
        {
            TenantId = host.TenantId,
            SchoolId = host.SchoolId,
            Phone = phone,
            IpAddress = ipAddress,
            CodeHash = OtpCodes.Hash(otp),
            ExpiresAt = now.AddMinutes(OtpPolicy.TtlMinutes),
            PayloadJson = JsonSerializer.Serialize(new LeadPayload(true,
                request.ContactName.Trim(), request.SchoolName.Trim(), phone, request.Email.Trim(), request.StudentCount, Clean(request.Notes)), Json)
        };
        db.EnquiryOtpChallenges.Add(challenge);
        await db.SaveChangesAsync(ct);

        if (string.Equals(config["Notifications:DemoMode"], "true", StringComparison.OrdinalIgnoreCase))
        {
            log.LogWarning("Demo request OTP demo mode is ON: the code is returned to the browser instead of being sent.");
            return new EnquiryOtpRequestResult(challenge.Id, challenge.ExpiresAt, otp, "demo");
        }

        var sent = await notifications.SendAsync(new DirectSendRequest(
            host.TenantId, host.SchoolId,
            "Demo request verification code",
            $"Your verification code is {otp}. It expires in {OtpPolicy.TtlMinutes} minutes. Do not share it with anyone.",
            "lead.otp",
            [NotificationChannel.WhatsApp, NotificationChannel.Sms, NotificationChannel.Email],
            phone, request.Email, request.ContactName,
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

    public async Task VerifyAsync(DemoRequestVerify request, string ipAddress, CancellationToken ct = default)
    {
        var challenge = await db.EnquiryOtpChallenges.FirstOrDefaultAsync(c => c.Id == request.ChallengeId, ct);
        if (challenge is null || challenge.ConsumedAt is not null || !challenge.PayloadJson.Contains("\"isLead\":true"))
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

        var p = JsonSerializer.Deserialize<LeadPayload>(challenge.PayloadJson, Json)
            ?? throw new InvalidOperationException("Request details are missing.");
        challenge.ConsumedAt = DateTime.UtcNow;

        // The same person asking twice should not create two leads.
        var cutoff = DateTime.UtcNow.AddDays(-30);
        var existing = await db.Leads.FirstOrDefaultAsync(l => l.Phone == p.Phone && l.CreatedAt >= cutoff
            && l.Status != "Won" && l.Status != "Lost", ct);
        Lead lead;
        if (existing is not null)
        {
            lead = existing;
            lead.VerifiedAt = DateTime.UtcNow;
            lead.Activities.Add(new LeadActivity { ActorName = "Website", Action = "Requested again",
                Note = Clean($"{p.SchoolName}. {p.Notes}") });
        }
        else
        {
            lead = new Lead
            {
                ContactName = p.ContactName, SchoolName = p.SchoolName, Phone = p.Phone, Email = p.Email,
                StudentCount = p.StudentCount, Notes = p.Notes, Source = "Website", Status = "New", VerifiedAt = DateTime.UtcNow,
                NextFollowUpOn = DateOnly.FromDateTime(DateTime.UtcNow)
            };
            lead.Activities.Add(new LeadActivity { ActorName = "Website", Action = "Created", NewStatus = "New",
                Note = $"Demo request verified from IP {ipAddress}" });
            db.Leads.Add(lead);
        }
        await db.SaveChangesAsync(ct);
        await NotifyOwnerAsync(lead, challenge.TenantId, challenge.SchoolId, ct);
    }

    // ---------- owner side ----------

    public async Task<IReadOnlyList<LeadDto>> ListAsync(string? status, string? search, bool dueOnly, CancellationToken ct = default)
    {
        var q = db.Leads.AsNoTracking().AsQueryable();
        if (!string.IsNullOrWhiteSpace(status))
        {
            if (status == "Open") q = q.Where(l => l.Status != "Won" && l.Status != "Lost");
            else q = q.Where(l => l.Status == status);
        }
        if (dueOnly)
        {
            var today = DateOnly.FromDateTime(DateTime.UtcNow);
            q = q.Where(l => l.Status != "Won" && l.Status != "Lost" && l.NextFollowUpOn != null && l.NextFollowUpOn <= today);
        }
        if (!string.IsNullOrWhiteSpace(search))
        {
            var s = search.Trim().ToLower();
            q = q.Where(l => l.ContactName.ToLower().Contains(s) || l.SchoolName.ToLower().Contains(s)
                || l.Phone.Contains(s) || l.Email.ToLower().Contains(s));
        }
        var rows = await q.OrderByDescending(l => l.CreatedAt).Take(300).ToListAsync(ct);
        return rows.Select(Map).ToList();
    }

    public async Task<LeadStatsDto> StatsAsync(CancellationToken ct = default)
    {
        var today = DateOnly.FromDateTime(DateTime.UtcNow);
        var week = DateTime.UtcNow.AddDays(-7);
        var rows = await db.Leads.AsNoTracking().Select(l => new { l.Status, l.NextFollowUpOn, l.CreatedAt }).ToListAsync(ct);
        var byStatus = Statuses.ToDictionary(s => s, s => rows.Count(r => r.Status == s));
        var open = rows.Where(r => r.Status != "Won" && r.Status != "Lost").ToList();
        return new LeadStatsDto(
            rows.Count,
            rows.Count(r => r.CreatedAt >= week),
            open.Count,
            open.Count(r => r.NextFollowUpOn == today),
            open.Count(r => r.NextFollowUpOn < today),
            byStatus["Won"],
            byStatus);
    }

    public async Task<LeadDetailDto?> GetAsync(Guid id, CancellationToken ct = default)
    {
        var lead = await db.Leads.AsNoTracking().FirstOrDefaultAsync(l => l.Id == id, ct);
        if (lead is null) return null;
        var acts = await db.LeadActivities.AsNoTracking().Where(a => a.LeadId == id)
            .OrderByDescending(a => a.CreatedAt)
            .Select(a => new LeadActivityDto(a.Id, a.ActorName, a.Action, a.Note, a.OldStatus, a.NewStatus, a.CreatedAt))
            .ToListAsync(ct);
        return new LeadDetailDto(Map(lead), acts);
    }

    public async Task<LeadDto> CreateAsync(CreateLeadRequest req, string actor, CancellationToken ct = default)
    {
        var phone = PhoneNumber.Normalize(req.Phone) ?? throw new InvalidOperationException("Enter a valid mobile number.");
        if (string.IsNullOrWhiteSpace(req.ContactName)) throw new InvalidOperationException("Contact name is required.");
        if (string.IsNullOrWhiteSpace(req.SchoolName)) throw new InvalidOperationException("School name is required.");
        var email = (req.Email ?? "").Trim();
        if (email.Length > 0 && !IsValidEmail(email)) throw new InvalidOperationException("Enter a valid email address.");
        var source = Sources.FirstOrDefault(s => string.Equals(s, req.Source, StringComparison.OrdinalIgnoreCase)) ?? "Phone";
        var lead = new Lead
        {
            ContactName = req.ContactName.Trim(), SchoolName = req.SchoolName.Trim(), Phone = phone, Email = email,
            StudentCount = req.StudentCount, Notes = Clean(req.Notes), Source = source, Status = "New",
            NextFollowUpOn = DateOnly.FromDateTime(DateTime.UtcNow)
        };
        lead.Activities.Add(new LeadActivity { ActorName = actor, Action = "Created", NewStatus = "New", Note = $"Added by {actor} ({source})" });
        db.Leads.Add(lead);
        await db.SaveChangesAsync(ct);
        return Map(lead);
    }

    public async Task<LeadDto> UpdateAsync(Guid id, UpdateLeadRequest req, string actor, CancellationToken ct = default)
    {
        var lead = await db.Leads.FirstOrDefaultAsync(l => l.Id == id, ct) ?? throw new InvalidOperationException("Lead not found.");
        if (!string.IsNullOrWhiteSpace(req.Status) && req.Status != lead.Status)
        {
            var next = Statuses.FirstOrDefault(s => string.Equals(s, req.Status, StringComparison.OrdinalIgnoreCase))
                ?? throw new InvalidOperationException("Invalid lead status.");
            db.LeadActivities.Add(new LeadActivity { LeadId = lead.Id, ActorName = actor, Action = "StatusChange", OldStatus = lead.Status, NewStatus = next });
            lead.Status = next;
            if (next is "Won" or "Lost") lead.NextFollowUpOn = null;
            if (next != "New") lead.LastContactedAt = DateTime.UtcNow;
        }
        if (req.AssignedTo is not null && req.AssignedTo.Trim() != (lead.AssignedTo ?? ""))
        {
            var who = Clean(req.AssignedTo);
            lead.AssignedTo = who;
            db.LeadActivities.Add(new LeadActivity { LeadId = lead.Id, ActorName = actor, Action = "Assigned", Note = who is null ? "Unassigned" : $"Assigned to {who}" });
        }
        if (req.ClearFollowUp && lead.NextFollowUpOn is not null)
        {
            lead.NextFollowUpOn = null;
            db.LeadActivities.Add(new LeadActivity { LeadId = lead.Id, ActorName = actor, Action = "FollowUp", Note = "Follow-up cleared" });
        }
        else if (req.NextFollowUpOn is not null && req.NextFollowUpOn != lead.NextFollowUpOn)
        {
            lead.NextFollowUpOn = req.NextFollowUpOn;
            db.LeadActivities.Add(new LeadActivity { LeadId = lead.Id, ActorName = actor, Action = "FollowUp", Note = $"Next follow-up {req.NextFollowUpOn:dd MMM yyyy}" });
        }
        await db.SaveChangesAsync(ct);
        return Map(lead);
    }

    public async Task AddNoteAsync(Guid id, string note, string? action, string actor, CancellationToken ct = default)
    {
        if (string.IsNullOrWhiteSpace(note)) throw new InvalidOperationException("Note is required.");
        var lead = await db.Leads.FirstOrDefaultAsync(l => l.Id == id, ct) ?? throw new InvalidOperationException("Lead not found.");
        db.LeadActivities.Add(new LeadActivity { LeadId = lead.Id, ActorName = actor, Action = string.IsNullOrWhiteSpace(action) ? "Note" : action.Trim(), Note = note.Trim() });
        lead.LastContactedAt = DateTime.UtcNow;
        await db.SaveChangesAsync(ct);
    }

    // ---------- helpers ----------

    private async Task<(Guid TenantId, Guid SchoolId)> ResolveHostAsync(CancellationToken ct)
    {
        var slug = (config["Sales:HostSchoolCode"] ?? "bright-future").Trim().ToLowerInvariant();
        var tenant = await db.Tenants.AsNoTracking().FirstOrDefaultAsync(t => t.Slug == slug && t.IsActive, ct)
            ?? await db.Tenants.AsNoTracking().Where(t => t.IsActive).OrderBy(t => t.CreatedAt).FirstOrDefaultAsync(ct)
            ?? throw new InvalidOperationException("The demo service is not ready yet. Please try again later.");
        var school = await db.Schools.AsNoTracking().FirstOrDefaultAsync(s => s.TenantId == tenant.Id, ct)
            ?? throw new InvalidOperationException("The demo service is not ready yet. Please try again later.");
        return (tenant.Id, school.Id);
    }

    private async Task NotifyOwnerAsync(Lead lead, Guid tenantId, Guid schoolId, CancellationToken ct)
    {
        var ownerPhone = PhoneNumber.Normalize(config["Notifications:OwnerPhone"]);
        var ownerEmail = config["Notifications:OwnerEmail"];
        if (ownerPhone is null && string.IsNullOrWhiteSpace(ownerEmail)) return;
        var text = $"New demo request\nName: {lead.ContactName}\nSchool: {lead.SchoolName}\nPhone: {lead.Phone}\nEmail: {lead.Email}\n"
                   + (lead.StudentCount is null ? "" : $"Students: {lead.StudentCount}\n")
                   + (string.IsNullOrWhiteSpace(lead.Notes) ? "" : $"Notes: {lead.Notes}");
        try
        {
            await notifications.SendAsync(new DirectSendRequest(
                tenantId, schoolId, $"Demo request from {lead.SchoolName}", text, "lead.owner",
                [NotificationChannel.WhatsApp, NotificationChannel.Email],
                ownerPhone, ownerEmail, "Owner",
                WhatsAppTemplate: "enquiry_alert",
                TemplateParameters: [lead.ContactName, lead.Phone, "Demo request"]), ct);
        }
        catch (Exception ex) when (ex is not OperationCanceledException)
        {
            log.LogWarning("Owner notification failed: {Error}", ex.GetType().Name);
        }
    }

    private static LeadDto Map(Lead l) => new(l.Id, l.ContactName, l.SchoolName, l.Phone, l.Email, l.StudentCount, l.Notes,
        l.Source, l.Status, l.AssignedTo, l.NextFollowUpOn, l.VerifiedAt, l.LastContactedAt, l.CreatedAt);

    private static string? Clean(string? s) => string.IsNullOrWhiteSpace(s) ? null : s.Trim();

    private static bool IsValidEmail(string email) =>
        System.Net.Mail.MailAddress.TryCreate(email.Trim(), out var a) && a.Address.Length == email.Trim().Length && email.Contains('.');
}
