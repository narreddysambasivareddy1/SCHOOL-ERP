using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.Logging;
using SchoolERP.Application.Interfaces;
using SchoolERP.Domain.Entities;
using SchoolERP.Domain.Enums;
using SchoolERP.Infrastructure.Data;
using SchoolERP.Infrastructure.Notifications;

namespace SchoolERP.Infrastructure.Services;

public class NotificationService(AppDbContext db, IConfiguration config, ILogger<NotificationService> log, IEnumerable<INotificationChannel> channels) : INotificationService
{
    public async Task<int> DispatchAsync(NotificationDispatchRequest request, CancellationToken ct = default)
    {
        if (request.Recipients.Count == 0 || request.Channels.Count == 0) return 0;

        var settings = await db.IntegrationSettings
            .Where(s => s.SchoolId == request.SchoolId && s.TenantId == request.TenantId)
            .ToListAsync(ct);

        var count = 0;
        foreach (var recipient in request.Recipients)
        {
            foreach (var channel in request.Channels)
            {
                var (providerKey, address) = Resolve(channel, recipient);
                if (string.IsNullOrWhiteSpace(address) && channel != NotificationChannel.InApp)
                    continue;

                var setting = settings.FirstOrDefault(s => s.ProviderKey == providerKey);
                var sandbox = setting?.IsSandbox != false
                    || string.Equals(config["Integrations:Mode"], "Sandbox", StringComparison.OrdinalIgnoreCase);
                var enabled = setting?.IsEnabled ?? channel == NotificationChannel.InApp;

                var msg = new NotificationMessage
                {
                    TenantId = request.TenantId,
                    SchoolId = request.SchoolId,
                    Title = request.Title,
                    Body = request.Body,
                    Channel = channel,
                    RecipientRef = $"{recipient.Ref}|{(channel == NotificationChannel.InApp || channel == NotificationChannel.WebPush ? address : PhoneNumber.MaskAddress(address))}",
                    TemplateKey = request.TemplateKey,
                    Provider = providerKey,
                    Status = enabled ? (sandbox ? "SandboxSent" : "Queued") : "Skipped",
                    SentAt = enabled ? DateTime.UtcNow : null,
                    ProviderMessageId = enabled ? $"dummy_{channel.ToString().ToLowerInvariant()}_{Guid.NewGuid():N}" : null,
                    ErrorDetails = enabled
                        ? (sandbox ? "Sandbox mode — no external provider call. Replace dummy keys when the school provides live credentials." : null)
                        : "Channel disabled in school integrations."
                };
                db.NotificationMessages.Add(msg);
                count++;
            }
        }

        await db.SaveChangesAsync(ct);
        log.LogInformation("Dispatched {Count} notification rows for {Template} school {SchoolId}",
            count, request.TemplateKey, request.SchoolId);
        return count;
    }

    public async Task<DirectSendResult> SendAsync(DirectSendRequest request, CancellationToken ct = default)
    {
        var realSend = string.Equals(config["Notifications:RealSend"], "true", StringComparison.OrdinalIgnoreCase);
        var rows = new List<NotificationMessage>();
        NotificationChannel? deliveredVia = null;
        string? lastError = null;

        foreach (var kind in request.Channels)
        {
            var address = kind switch
            {
                NotificationChannel.Email => request.Email,
                NotificationChannel.Sms or NotificationChannel.WhatsApp => request.Phone,
                _ => null
            };
            if (string.IsNullOrWhiteSpace(address)) continue;

            var channel = channels.FirstOrDefault(c => c.Channel == kind);
            string status;
            string? error = null;
            string? providerId = null;

            if (channel is null || !channel.IsConfigured)
            {
                status = "Skipped";
                error = "Channel is not configured.";
            }
            else if (!realSend)
            {
                status = "Skipped";
                error = "Real sending is off (Notifications__RealSend is not true).";
            }
            else
            {
                ChannelResult result;
                try
                {
                    result = await channel.SendAsync(new ChannelMessage(
                        address, request.Text, request.Title, request.WhatsAppTemplate, request.TemplateParameters), ct);
                }
                catch (Exception ex) when (ex is not OperationCanceledException)
                {
                    result = ChannelResult.Fail("Channel error: " + ex.GetType().Name);
                }
                status = result.Success ? "Sent" : "Failed";
                error = result.Error;
                providerId = result.ProviderMessageId;
            }

            if (status == "Sent") deliveredVia ??= kind; else lastError = error;

            rows.Add(new NotificationMessage
            {
                TenantId = request.TenantId,
                SchoolId = request.SchoolId,
                Title = request.Title,
                // One-time codes are never written to the log.
                Body = request.SensitiveBody ? "[hidden]" : request.Text,
                Channel = kind,
                RecipientRef = $"{request.RecipientName ?? "direct"}|{PhoneNumber.MaskAddress(address)}",
                TemplateKey = request.TemplateKey,
                Provider = kind.ToString().ToLowerInvariant(),
                Status = status,
                SentAt = status == "Sent" ? DateTime.UtcNow : null,
                ProviderMessageId = providerId,
                ErrorDetails = error is null ? null : (error.Length > 300 ? error[..300] : error)
            });

            if (status == "Sent" && request.StopAtFirstSuccess) break;
        }

        if (rows.Count > 0)
        {
            db.NotificationMessages.AddRange(rows);
            await db.SaveChangesAsync(ct);
        }
        log.LogInformation("Direct send {Template}: {Attempts} attempt(s), delivered={Delivered}",
            request.TemplateKey, rows.Count, deliveredVia is not null);

        return new DirectSendResult(deliveredVia is not null, deliveredVia, deliveredVia is null ? (lastError ?? "No channel could deliver the message.") : null);
    }

    private static (string ProviderKey, string? Address) Resolve(NotificationChannel channel, NotificationRecipient recipient) =>
        channel switch
        {
            NotificationChannel.Email => ("email", recipient.Email),
            NotificationChannel.Sms => ("sms", recipient.Phone),
            NotificationChannel.WhatsApp => ("whatsapp", recipient.Phone),
            NotificationChannel.WebPush => ("fcm", recipient.Ref),
            _ => ("inapp", recipient.Ref)
        };
}
