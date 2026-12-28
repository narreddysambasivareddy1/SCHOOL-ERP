using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.RateLimiting;
using Microsoft.AspNetCore.SignalR;
using SchoolERP.API.Authorization;
using SchoolERP.API.Hubs;
using SchoolERP.Application.Interfaces;

namespace SchoolERP.API.Controllers;

[ApiController]
[AllowAnonymous]
[Route("api/public/{schoolCode}/enquiries")]
public class PublicEnquiriesController(IEnquiryService enquiries, IHubContext<EnquiryHub> hub) : ControllerBase
{
    [HttpPost("otp")]
    [EnableRateLimiting("enquiry-otp")]
    public async Task<IActionResult> RequestOtp(string schoolCode, [FromBody] EnquiryOtpRequest body, CancellationToken ct)
    {
        try
        {
            var result = await enquiries.RequestOtpAsync(schoolCode, body, ClientIp(), ct);
            return Ok(new
            {
                result.ChallengeId,
                result.ExpiresAt,
                result.Channel,
                sandboxOtp = result.SandboxOtp,
                message = result.Channel is null ? "Verification code sent."
                    : result.Channel == "demo" ? "Demo mode: nothing was sent. Your code is shown below."
                    : $"Verification code sent by {DescribeChannel(result.Channel)}."
            });
        }
        catch (OtpRateLimitException ex)
        {
            Response.Headers.RetryAfter = ex.RetryAfterSeconds.ToString();
            return StatusCode(StatusCodes.Status429TooManyRequests, new { error = ex.Message, retryAfterSeconds = ex.RetryAfterSeconds });
        }
        catch (InvalidOperationException ex)
        {
            return BadRequest(new { error = ex.Message });
        }
    }

    [HttpPost("otp/verify")]
    [EnableRateLimiting("enquiry-verify")]
    public async Task<IActionResult> Verify(string schoolCode, [FromBody] EnquiryVerifyRequest body, CancellationToken ct)
    {
        try
        {
            var item = await enquiries.VerifyOtpAsync(body, ClientIp(), ct);
            await hub.Clients.Group($"tenant:{item.TenantId}").SendAsync("enquiryReceived", item, ct);
            return Ok(new { item.Id, item.Status, item.Kind, message = "Enquiry verified. Front office has been notified." });
        }
        catch (InvalidOperationException ex)
        {
            return BadRequest(new { error = ex.Message });
        }
    }

    private static string DescribeChannel(string channel) => channel switch
    {
        "WhatsApp" => "WhatsApp",
        "Sms" => "SMS",
        "Email" => "email",
        _ => channel
    };

    private string ClientIp()
    {
        return ClientAddress.Resolve(
            HttpContext.Connection.RemoteIpAddress,
            Request.Headers["X-Real-IP"].FirstOrDefault(),
            Request.Headers["X-Forwarded-For"].FirstOrDefault());
    }
}
