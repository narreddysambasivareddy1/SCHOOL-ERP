using System.Net;
using System.Net.Sockets;

namespace SchoolERP.API.Authorization;

public static class ClientAddress
{
    /// <summary>
    /// Uses the connection address when the caller is not a private proxy.
    /// Behind nginx, the connection is a private address and X-Real-IP is the client
    /// nginx observed. The first X-Forwarded-For value is ignored because callers can set it.
    /// </summary>
    public static string Resolve(IPAddress? remote, string? realIp, string? forwardedFor)
    {
        if (remote is not null && !IsPrivateOrLoopback(remote))
            return remote.ToString();

        if (!string.IsNullOrWhiteSpace(realIp))
            return realIp.Trim();

        if (!string.IsNullOrWhiteSpace(forwardedFor))
        {
            var parts = forwardedFor.Split(',', StringSplitOptions.RemoveEmptyEntries | StringSplitOptions.TrimEntries);
            if (parts.Length > 0)
                return parts[^1];
        }

        return remote?.ToString() ?? "unknown";
    }

    public static bool IsPrivateOrLoopback(IPAddress address)
    {
        if (IPAddress.IsLoopback(address)) return true;
        if (address.IsIPv4MappedToIPv6)
            address = address.MapToIPv4();
        if (address.AddressFamily != AddressFamily.InterNetwork)
            return address.IsIPv6LinkLocal || address.IsIPv6SiteLocal;

        var bytes = address.GetAddressBytes();
        return bytes[0] == 10
            || (bytes[0] == 172 && bytes[1] >= 16 && bytes[1] <= 31)
            || (bytes[0] == 192 && bytes[1] == 168)
            || (bytes[0] == 100 && bytes[1] >= 64 && bytes[1] <= 127);
    }
}
