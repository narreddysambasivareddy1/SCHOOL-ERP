using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Text.Json;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.Logging;
using SchoolERP.Application.Interfaces;
using SchoolERP.Domain.Enums;

namespace SchoolERP.Infrastructure.Notifications;

/// <summary>
/// WhatsApp through Meta's official Cloud API (Graph API).
///
/// Testing: Meta's free test number sends plain text, but only to approved recipient numbers that have
/// messaged the test number in the last 24 hours. Leave <c>Notifications:WhatsApp:UseTemplates</c> false.
///
/// Live: turn <c>UseTemplates</c> on and map each logical template key (for example "otp") to an approved
/// template under <c>Notifications:WhatsApp:Templates:{key}</c>. Callers do not change.
/// </summary>
public sealed class WhatsAppChannel : INotificationChannel
{
    private static readonly HttpClient SharedClient = new() { Timeout = TimeSpan.FromSeconds(20) };

    private readonly IConfiguration _config;
    private readonly ILogger<WhatsAppChannel> _log;
    private readonly HttpClient _http;

    public WhatsAppChannel(IConfiguration config, ILogger<WhatsAppChannel> log) : this(config, log, SharedClient) { }

    public WhatsAppChannel(IConfiguration config, ILogger<WhatsAppChannel> log, HttpClient http)
    {
        _config = config;
        _log = log;
        _http = http;
    }

    public NotificationChannel Channel => NotificationChannel.WhatsApp;

    private string? Token => _config["Notifications:WhatsApp:AccessToken"];
    private string? PhoneNumberId => _config["Notifications:WhatsApp:PhoneNumberId"];

    public bool IsConfigured =>
        !string.IsNullOrWhiteSpace(Token) && !string.IsNullOrWhiteSpace(PhoneNumberId)
        && !Token!.StartsWith("DUMMY", StringComparison.OrdinalIgnoreCase);

    public async Task<ChannelResult> SendAsync(ChannelMessage message, CancellationToken ct = default)
    {
        if (!IsConfigured) return ChannelResult.Fail("WhatsApp is not configured.");

        var baseUrl = (_config["Notifications:WhatsApp:BaseUrl"] ?? "https://graph.facebook.com").TrimEnd('/');
        var version = _config["Notifications:WhatsApp:ApiVersion"] ?? "v21.0";
        var url = $"{baseUrl}/{version}/{PhoneNumberId}/messages";

        object payload;
        var useTemplates = string.Equals(_config["Notifications:WhatsApp:UseTemplates"], "true", StringComparison.OrdinalIgnoreCase);
        if (useTemplates)
        {
            var templateName = string.IsNullOrWhiteSpace(message.TemplateName)
                ? null
                : _config[$"Notifications:WhatsApp:Templates:{message.TemplateName}"];
            if (string.IsNullOrWhiteSpace(templateName))
                return ChannelResult.Fail($"No approved WhatsApp template is configured for '{message.TemplateName}'.");

            payload = BuildTemplatePayload(message, templateName);
        }
        else
        {
            payload = new
            {
                messaging_product = "whatsapp",
                to = PhoneNumber.Digits(message.Recipient),
                type = "text",
                text = new { preview_url = false, body = message.Text }
            };
        }

        try
        {
            using var request = new HttpRequestMessage(HttpMethod.Post, url) { Content = JsonContent.Create(payload) };
            request.Headers.Authorization = new AuthenticationHeaderValue("Bearer", Token);

            using var response = await _http.SendAsync(request, ct);
            var body = await response.Content.ReadAsStringAsync(ct);

            if (response.IsSuccessStatusCode)
            {
                using var doc = JsonDocument.Parse(body);
                var id = doc.RootElement.TryGetProperty("messages", out var messages)
                         && messages.ValueKind == JsonValueKind.Array && messages.GetArrayLength() > 0
                         && messages[0].TryGetProperty("id", out var idProp)
                    ? idProp.GetString()
                    : null;
                return ChannelResult.Ok(id);
            }

            return ChannelResult.Fail($"WhatsApp rejected the message ({(int)response.StatusCode}): {ExtractError(body)}");
        }
        catch (Exception ex) when (ex is HttpRequestException or TaskCanceledException or JsonException)
        {
            _log.LogWarning("WhatsApp send failed: {Error}", ex.GetType().Name);
            return ChannelResult.Fail("Could not reach WhatsApp.");
        }
    }

    private object BuildTemplatePayload(ChannelMessage message, string templateName)
    {
        var language = _config["Notifications:WhatsApp:TemplateLanguage"] ?? "en_US";
        var values = message.TemplateParameters ?? [];
        var components = new List<object>();

        if (values.Count > 0)
        {
            components.Add(new
            {
                type = "body",
                parameters = values.Select(v => new { type = "text", text = v }).ToArray()
            });
        }

        // Authentication templates carry the code in a copy-code button as well as in the body.
        var otpButton = string.Equals(_config["Notifications:WhatsApp:OtpButton"], "true", StringComparison.OrdinalIgnoreCase);
        if (otpButton && values.Count > 0)
        {
            components.Add(new
            {
                type = "button",
                sub_type = "url",
                index = "0",
                parameters = new[] { new { type = "text", text = values[0] } }
            });
        }

        return new
        {
            messaging_product = "whatsapp",
            to = PhoneNumber.Digits(message.Recipient),
            type = "template",
            template = new { name = templateName, language = new { code = language }, components }
        };
    }

    private static string ExtractError(string body)
    {
        try
        {
            using var doc = JsonDocument.Parse(body);
            if (doc.RootElement.TryGetProperty("error", out var error) && error.TryGetProperty("message", out var msg))
            {
                var text = msg.GetString() ?? "unknown error";
                return text.Length > 200 ? text[..200] : text;
            }
        }
        catch (JsonException) { }
        return "unknown error";
    }
}
