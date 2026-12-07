using System.Net;
using System.Net.Mail;
using Microsoft.Extensions.Configuration;
using SchoolERP.Application.Interfaces;

namespace SchoolERP.Infrastructure.Services;

public sealed class EmailDeliveryService(IConfiguration config) : IEmailDeliveryService
{
    public bool IsConfigured =>
        !string.IsNullOrWhiteSpace(config["Email:SmtpHost"])
        && !string.IsNullOrWhiteSpace(config["Email:FromAddress"]);

    public async Task<bool> SendAsync(EmailDeliveryRequest request, CancellationToken ct = default)
    {
        if (!IsConfigured) return false;

        using var client = new SmtpClient(config["Email:SmtpHost"])
        {
            Port = int.TryParse(config["Email:SmtpPort"], out var port) ? port : 587,
            EnableSsl = !string.Equals(config["Email:EnableSsl"], "false", StringComparison.OrdinalIgnoreCase),
            UseDefaultCredentials = false
        };

        if (!string.IsNullOrWhiteSpace(config["Email:Username"]))
        {
            client.Credentials = new NetworkCredential(
                config["Email:Username"],
                config["Email:Password"]);
        }

        using var message = new MailMessage
        {
            From = new MailAddress(
                config["Email:FromAddress"]!,
                config["Email:FromName"] ?? "School ERP"),
            Subject = request.Subject,
            Body = request.HtmlBody,
            IsBodyHtml = true
        };
        message.To.Add(request.To);

        var view = AlternateView.CreateAlternateViewFromString(
            request.TextBody, null, "text/plain");
        message.AlternateViews.Add(view);

        await client.SendMailAsync(message, ct);
        return true;
    }
}
