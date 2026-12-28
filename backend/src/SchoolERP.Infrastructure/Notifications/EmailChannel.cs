using System.Net;
using MailKit.Net.Smtp;
using MailKit.Security;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.Logging;
using MimeKit;
using SchoolERP.Application.Interfaces;
using SchoolERP.Domain.Enums;

namespace SchoolERP.Infrastructure.Notifications;

/// <summary>
/// E-mail over SMTP using MailKit. Settings come from <c>Notifications:Email:*</c>.
/// Locally the docker compose file points this at the Mailpit container (host "mailpit", port 1025,
/// Security "None"); read the messages at http://localhost:8025.
/// </summary>
public sealed class EmailChannel(IConfiguration config, ILogger<EmailChannel> log) : INotificationChannel
{
    public NotificationChannel Channel => NotificationChannel.Email;

    private string? Host => config["Notifications:Email:Host"];
    private string? FromAddress => config["Notifications:Email:FromAddress"];

    public bool IsConfigured => !string.IsNullOrWhiteSpace(Host) && !string.IsNullOrWhiteSpace(FromAddress);

    public async Task<ChannelResult> SendAsync(ChannelMessage message, CancellationToken ct = default)
    {
        if (!IsConfigured) return ChannelResult.Fail("E-mail is not configured.");

        try
        {
            var mime = new MimeMessage();
            mime.From.Add(new MailboxAddress(config["Notifications:Email:FromName"] ?? "School ERP", FromAddress!));
            mime.To.Add(MailboxAddress.Parse(message.Recipient));
            mime.Subject = string.IsNullOrWhiteSpace(message.Subject) ? "Notification" : message.Subject;
            mime.Body = new BodyBuilder
            {
                TextBody = message.Text,
                HtmlBody = "<p>" + WebUtility.HtmlEncode(message.Text).Replace("\n", "<br>") + "</p>"
            }.ToMessageBody();

            var port = int.TryParse(config["Notifications:Email:Port"], out var p) ? p : 587;
            var security = (config["Notifications:Email:Security"] ?? "StartTls").ToLowerInvariant() switch
            {
                "none" => SecureSocketOptions.None,
                "ssl" or "sslonconnect" => SecureSocketOptions.SslOnConnect,
                _ => SecureSocketOptions.StartTls
            };

            using var client = new SmtpClient();
            await client.ConnectAsync(Host!, port, security, ct);

            var username = config["Notifications:Email:Username"];
            if (!string.IsNullOrWhiteSpace(username))
                await client.AuthenticateAsync(username, config["Notifications:Email:Password"] ?? string.Empty, ct);

            await client.SendAsync(mime, ct);
            await client.DisconnectAsync(true, ct);
            return ChannelResult.Ok(mime.MessageId);
        }
        catch (Exception ex) when (ex is not OperationCanceledException)
        {
            // The recipient address is deliberately not logged.
            log.LogWarning("E-mail send failed: {Error}", ex.GetType().Name);
            return ChannelResult.Fail("E-mail could not be sent: " + ex.GetType().Name);
        }
    }
}
