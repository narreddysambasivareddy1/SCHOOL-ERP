using SchoolERP.Domain.Enums;

namespace SchoolERP.Application.Interfaces;

/// <summary>One message to one recipient on one channel.</summary>
/// <param name="Recipient">E.164 phone number for WhatsApp/SMS, e-mail address for e-mail.</param>
/// <param name="Text">Plain text body. Used as-is for free-text sending.</param>
/// <param name="Subject">E-mail subject (ignored by phone channels).</param>
/// <param name="TemplateName">Logical template key (for example "otp"). The WhatsApp channel maps it to the
/// approved template name from configuration when templates are switched on.</param>
/// <param name="TemplateParameters">Ordered values for the template placeholders.</param>
public record ChannelMessage(
    string Recipient,
    string Text,
    string? Subject = null,
    string? TemplateName = null,
    IReadOnlyList<string>? TemplateParameters = null);

public record ChannelResult(bool Success, string? ProviderMessageId = null, string? Error = null)
{
    public static ChannelResult Ok(string? providerMessageId = null) => new(true, providerMessageId, null);
    public static ChannelResult Fail(string error) => new(false, null, error);
}

/// <summary>
/// A way of delivering a message (WhatsApp, e-mail, SMS). Callers never talk to a provider directly:
/// they go through <see cref="INotificationService"/>, which picks and logs the channel.
/// </summary>
public interface INotificationChannel
{
    NotificationChannel Channel { get; }

    /// <summary>True when the credentials needed to send are present in configuration.</summary>
    bool IsConfigured { get; }

    /// <summary>Sends one message. Must not throw for provider or network errors: return a failed result instead.</summary>
    Task<ChannelResult> SendAsync(ChannelMessage message, CancellationToken ct = default);
}

/// <summary>Raised when a visitor asks for codes too quickly. Carries how long to wait.</summary>
public class OtpRateLimitException(string message, int retryAfterSeconds) : InvalidOperationException(message)
{
    public int RetryAfterSeconds { get; } = retryAfterSeconds;
}
