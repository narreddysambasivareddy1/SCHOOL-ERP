using System.Security.Cryptography;

namespace SchoolERP.Infrastructure.Notifications;

/// <summary>Limits for one-time codes. Kept in one place so the rules can be tested and changed together.</summary>
public static class OtpPolicy
{
    public const int TtlMinutes = 5;
    public const int MaxVerifyAttempts = 5;
    public const int PerPhonePerHour = 3;
    public const int PerIpPerHour = 10;
    public const int ResendCooldownSeconds = 30;

    /// <summary>
    /// Decides whether another code may be sent, given when earlier codes were requested
    /// for the same phone number and from the same IP address.
    /// </summary>
    public static OtpDecision Evaluate(
        IReadOnlyCollection<DateTime> phoneRequestsUtc,
        IReadOnlyCollection<DateTime> ipRequestsUtc,
        DateTime nowUtc)
    {
        var windowStart = nowUtc.AddHours(-1);
        var phone = phoneRequestsUtc.Where(t => t > windowStart).OrderByDescending(t => t).ToList();
        var ip = ipRequestsUtc.Where(t => t > windowStart).OrderByDescending(t => t).ToList();

        if (phone.Count > 0)
        {
            var wait = ResendCooldownSeconds - (int)Math.Ceiling((nowUtc - phone[0]).TotalSeconds);
            if (wait > 0) return new OtpDecision(false, wait, OtpDenyReason.Cooldown);
        }

        if (phone.Count >= PerPhonePerHour)
            return new OtpDecision(false, SecondsUntilSlotFrees(phone, PerPhonePerHour, nowUtc), OtpDenyReason.PhoneLimit);

        if (ip.Count >= PerIpPerHour)
            return new OtpDecision(false, SecondsUntilSlotFrees(ip, PerIpPerHour, nowUtc), OtpDenyReason.IpLimit);

        return new OtpDecision(true, 0, OtpDenyReason.None);
    }

    /// <summary>Requests are sorted newest first; the limit-th newest one leaves the one-hour window last.</summary>
    private static int SecondsUntilSlotFrees(List<DateTime> newestFirst, int limit, DateTime nowUtc)
    {
        var blocking = newestFirst[limit - 1];
        return Math.Max(1, (int)Math.Ceiling((blocking.AddHours(1) - nowUtc).TotalSeconds));
    }
}

public enum OtpDenyReason { None, Cooldown, PhoneLimit, IpLimit }

public record OtpDecision(bool Allowed, int RetryAfterSeconds, OtpDenyReason Reason);

/// <summary>Generation, hashing and checking of 6-digit codes. The code itself is never stored or logged.</summary>
public static class OtpCodes
{
    public const int Length = 6;

    /// <summary>A uniformly random 6-digit code from the operating system's secure random generator.</summary>
    public static string Generate() => RandomNumberGenerator.GetInt32(0, 1_000_000).ToString("D6");

    /// <summary>Salted one-way hash (BCrypt). Only this value is saved.</summary>
    public static string Hash(string code) => BCrypt.Net.BCrypt.HashPassword(code);

    /// <summary>
    /// Checks a submitted code against the stored hash. BCrypt's verify compares the hashes
    /// in constant time. Anything that is not exactly six digits is rejected without hashing.
    /// </summary>
    public static bool Verify(string? submitted, string hash)
    {
        var value = (submitted ?? string.Empty).Trim();
        if (value.Length != Length || !value.All(char.IsAsciiDigit)) return false;
        return BCrypt.Net.BCrypt.Verify(value, hash);
    }

    public static bool IsExpired(DateTime expiresAtUtc, DateTime nowUtc) => expiresAtUtc <= nowUtc;

    public static bool AttemptsExhausted(int attemptsUsed, int max = OtpPolicy.MaxVerifyAttempts) => attemptsUsed >= max;
}
