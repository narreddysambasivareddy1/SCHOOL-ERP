using System.Text.RegularExpressions;

namespace SchoolERP.Infrastructure.Notifications;

/// <summary>Phone number helpers: normalise to E.164 (default country India, +91), validate and mask.</summary>
public static class PhoneNumber
{
    private static readonly Regex E164 = new(@"^\+[1-9]\d{7,14}$", RegexOptions.Compiled);
    private static readonly Regex IndiaMobile = new(@"^\+91[6-9]\d{9}$", RegexOptions.Compiled);

    /// <summary>Returns the number in E.164 form (for example +919876543210), or null when it is not valid.</summary>
    public static string? Normalize(string? raw, string defaultCountryCode = "91")
    {
        if (string.IsNullOrWhiteSpace(raw)) return null;

        var text = raw.Trim();
        var digits = new string(text.Where(char.IsAsciiDigit).ToArray());
        if (digits.Length == 0) return null;

        string e164;
        if (text.StartsWith('+')) e164 = "+" + digits;
        else if (digits.StartsWith("00")) e164 = "+" + digits[2..];
        else if (defaultCountryCode == "91")
        {
            if (digits.Length == 10) e164 = "+91" + digits;
            else if (digits.Length == 11 && digits[0] == '0') e164 = "+91" + digits[1..];
            else if (digits.Length == 12 && digits.StartsWith("91")) e164 = "+" + digits;
            else return null;
        }
        else
        {
            e164 = "+" + defaultCountryCode + digits.TrimStart('0');
        }

        if (!E164.IsMatch(e164)) return null;
        if (e164.StartsWith("+91") && !IndiaMobile.IsMatch(e164)) return null;
        return e164;
    }

    /// <summary>Digits only, as the WhatsApp Cloud API expects ("919876543210").</summary>
    public static string Digits(string e164) => e164.TrimStart('+');

    /// <summary>Hides the middle of a phone number or an e-mail address so it can be logged safely.</summary>
    public static string MaskAddress(string? address)
    {
        if (string.IsNullOrWhiteSpace(address)) return string.Empty;
        var value = address.Trim();

        var at = value.IndexOf('@');
        if (at > 0) return value[0] + "***" + value[at..];

        if (value.Length <= 7) return "***";
        return value[..3] + new string('*', value.Length - 7) + value[^4..];
    }
}
