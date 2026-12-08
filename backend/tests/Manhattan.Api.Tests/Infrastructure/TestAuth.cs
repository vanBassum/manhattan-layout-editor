using System.Security.Claims;
using System.Text.Encodings.Web;
using Microsoft.AspNetCore.Authentication;
using Microsoft.Extensions.Logging;
using Microsoft.Extensions.Options;

namespace Manhattan.Api.Tests.Infrastructure;

/// <summary>
/// An authentication scheme that signs every request in as the owner, so areas can test their endpoints
/// before WP-AU brings the real login. A request with the <see cref="AnonymousHeader"/> header stays anonymous.
/// </summary>
public sealed class TestAuth(IOptionsMonitor<AuthenticationSchemeOptions> options, ILoggerFactory logger, UrlEncoder encoder)
    : AuthenticationHandler<AuthenticationSchemeOptions>(options, logger, encoder)
{
    public const string SchemeName = "Test";
    public const string AnonymousHeader = "X-Test-Anonymous";
    public const string OwnerSubject = "owner";
    public const string OwnerName = "Owner";

    protected override Task<AuthenticateResult> HandleAuthenticateAsync()
    {
        if (Request.Headers.ContainsKey(AnonymousHeader)) return Task.FromResult(AuthenticateResult.NoResult());

        var identity = new ClaimsIdentity([new Claim("sub", OwnerSubject), new Claim(ClaimTypes.Name, OwnerName)], SchemeName, ClaimTypes.Name, ClaimTypes.Role);
        return Task.FromResult(AuthenticateResult.Success(new AuthenticationTicket(new ClaimsPrincipal(identity), SchemeName)));
    }
}
