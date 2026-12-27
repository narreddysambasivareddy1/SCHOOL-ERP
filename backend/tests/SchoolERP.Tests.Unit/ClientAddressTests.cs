using System.Net;
using FluentAssertions;
using SchoolERP.API.Authorization;
using Xunit;

namespace SchoolERP.Tests.Unit;

public class ClientAddressTests
{
    [Fact]
    public void PublicCaller_IgnoresForwardedHeader()
    {
        var address = ClientAddress.Resolve(IPAddress.Parse("203.0.113.8"), "198.51.100.4", "198.51.100.9");
        address.Should().Be("203.0.113.8");
    }

    [Fact]
    public void PrivateProxy_UsesRealIpInsteadOfTheFirstForwardedValue()
    {
        var address = ClientAddress.Resolve(IPAddress.Parse("172.18.0.5"), "203.0.113.20", "198.51.100.9, 203.0.113.20");
        address.Should().Be("203.0.113.20");
    }
}
