using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Text;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.Logging;
using SchoolERP.Application.Interfaces;
using SchoolERP.Domain.Enums;

namespace SchoolERP.Infrastructure.Notifications;

/// <summary>
/// SMS. Pick the provider with <c>Notifications:Sms:Provider</c>:
///   "smsgate" - the open source Android SMS Gateway app (sms-gate.app), for testing with a spare phone.
///   "msg91"   - placeholder for a DLT-registered Indian provider, for production (see SendViaMsg91Async).
/// </summary>
public sealed class SmsChannel : INotificationChannel
{
    private static readonly HttpClient SharedClient = new() { Timeout = TimeSpan.FromSeconds(20) };

    private readonly IConfiguration _config;
    private readonly ILogger<SmsChannel> _log;
    private readonly HttpClient _http;

    public SmsChannel(IConfiguration config, ILogger<SmsChannel> log) : this(config, log, SharedClient) { }

    public SmsChannel(IConfiguration config, ILogger<SmsChannel> log, HttpClient http)
    {
        _config = config;
        _log = log;
        _http = http;
    }

    public NotificationChannel Channel => NotificationChannel.Sms;

    private string Provider => (_config["Notifications:Sms:Provider"] ?? "smsgate").ToLowerInvariant();

    public bool IsConfigured => Provider switch
    {
        "smsgate" => !string.IsNullOrWhiteSpace(_config["Notifications:Sms:BaseUrl"])
                     && !string.IsNullOrWhiteSpace(_config["Notifications:Sms:Username"])
                     && !string.IsNullOrWhiteSpace(_config["Notifications:Sms:Password"]),
        // Not implemented yet, so it must never look "configured" and swallow messages.
        _ => false
    };

    public Task<ChannelResult> SendAsync(ChannelMessage message, CancellationToken ct = default) => Provider switch
    {
        "smsgate" => SendViaSmsGateAsync(message, ct),
        "msg91" => SendViaMsg91Async(message, ct),
        _ => Task.FromResult(ChannelResult.Fail($"Unknown SMS provider '{Provider}'."))
    };

    private async Task<ChannelResult> SendViaSmsGateAsync(ChannelMessage message, CancellationToken ct)
    {
        if (!IsConfigured) return ChannelResult.Fail("SMS gateway is not configured.");

        // Local server on the phone:  http://<phone-ip>:8080      Cloud server: https://api.sms-gate.app/3rdparty/v1
        var url = _config["Notifications:Sms:BaseUrl"]!.TrimEnd('/') + "/message";
        try
        {
            using var request = new HttpRequestMessage(HttpMethod.Post, url)
            {
                Content = JsonContent.Create(new { message = message.Text, phoneNumbers = new[] { message.Recipient } })
            };
            var credentials = Convert.ToBase64String(Encoding.UTF8.GetBytes(
                $"{_config["Notifications:Sms:Username"]}:{_config["Notifications:Sms:Password"]}"));
            request.Headers.Authorization = new AuthenticationHeaderValue("Basic", credentials);

            using var response = await _http.SendAsync(request, ct);
            if (response.IsSuccessStatusCode) return ChannelResult.Ok();
            return ChannelResult.Fail($"SMS gateway rejected the message ({(int)response.StatusCode}).");
        }
        catch (Exception ex) when (ex is HttpRequestException or TaskCanceledException)
        {
            _log.LogWarning("SMS gateway send failed: {Error}", ex.GetType().Name);
            return ChannelResult.Fail("Could not reach the SMS gateway.");
        }
    }

    /// <summary>
    /// PRODUCTION PLUG-IN POINT. Indian SMS needs TRAI DLT registration (sender id + approved template).
    /// Call your provider here (for example MSG91's flow API with the DLT template id), return a
    /// ChannelResult, then make <see cref="IsConfigured"/> return true for "msg91" when its keys are present.
    /// </summary>
    private Task<ChannelResult> SendViaMsg91Async(ChannelMessage message, CancellationToken ct) =>
        Task.FromResult(ChannelResult.Fail("MSG91 is not connected yet. Add the DLT-registered provider call in SmsChannel.SendViaMsg91Async."));
}
