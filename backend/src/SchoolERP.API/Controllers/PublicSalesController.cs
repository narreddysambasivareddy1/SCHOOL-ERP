using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.RateLimiting;
using SchoolERP.API.Authorization;
using SchoolERP.Application.Interfaces;
using SchoolERP.Infrastructure.Services;

namespace SchoolERP.API.Controllers;

/// <summary>Public demo-request form of the EduCampus sales site. Creates a sales lead after the mobile number is verified.</summary>
[ApiController]
[AllowAnonymous]
[Route("api/public/sales/demo-requests")]
public class PublicSalesController(LeadService leads) : ControllerBase
{
    [HttpPost("otp")]
    [EnableRateLimiting("enquiry-otp")]
    public async Task<IActionResult> RequestOtp([FromBody] DemoRequestOtp body, CancellationToken ct)
    {
        try
        {
            var result = await leads.RequestOtpAsync(body, ClientIp(), ct);
            return Ok(new
            {
                result.ChallengeId,
                result.ExpiresAt,
                result.Channel,
                sandboxOtp = result.SandboxOtp,
                message = result.Channel is null ? "Verification code sent."
                    : result.Channel == "demo" ? "Demo mode: nothing was sent. Your code is shown below."
                    : $"Verification code sent by {(result.Channel == "Sms" ? "SMS" : result.Channel == "Email" ? "email" : result.Channel)}."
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
    public async Task<IActionResult> Verify([FromBody] DemoRequestVerify body, CancellationToken ct)
    {
        try
        {
            await leads.VerifyAsync(body, ClientIp(), ct);
            return Ok(new { message = "Thank you. Your demo request is received and your number is verified. Our team will contact you shortly." });
        }
        catch (InvalidOperationException ex)
        {
            return BadRequest(new { error = ex.Message });
        }
    }

    private string ClientIp() => ClientAddress.Resolve(
        HttpContext.Connection.RemoteIpAddress,
        Request.Headers["X-Real-IP"].FirstOrDefault(),
        Request.Headers["X-Forwarded-For"].FirstOrDefault());
}
