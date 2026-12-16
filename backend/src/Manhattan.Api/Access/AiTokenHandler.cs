using System.Text.Encodings.Web;
using Manhattan.Application.Access;
using Microsoft.AspNetCore.Authentication;
using Microsoft.Extensions.Options;

namespace Manhattan.Api.Access;

/// <summary>The token of an AI assistant. It only opens the MCP server, and that only opens with a token.</summary>
internal sealed class AiTokenHandler(
    IOptionsMonitor<AuthenticationSchemeOptions> options,
    ILoggerFactory logger,
    UrlEncoder encoder,
    AiConnections connections,
    IOptions<SignInSettings> settings)
    : AuthenticationHandler<AuthenticationSchemeOptions>(options, logger, encoder)
{
    public const string SchemeName = "AiToken";
    public const string Policy = "Ai";

    private const string Prefix = "Bearer ";

    protected override async Task<AuthenticateResult> HandleAuthenticateAsync()
    {
        var header = Request.Headers.Authorization.ToString();
        if (!header.StartsWith(Prefix, StringComparison.OrdinalIgnoreCase))
        {
            return AuthenticateResult.NoResult();
        }

        return await connections.UseAsync(header[Prefix.Length..].Trim(), Context.RequestAborted) is { } account
            ? AuthenticateResult.Success(new(SignedInUser.From(account, SchemeName), SchemeName))
            : AuthenticateResult.Fail("The token is not valid, or not any more.");
    }

    /// <summary>Says where to find out how to connect. An assistant then starts doing that by itself.</summary>
    protected override Task HandleChallengeAsync(AuthenticationProperties properties)
    {
        Response.StatusCode = StatusCodes.Status401Unauthorized;
        Response.Headers.WWWAuthenticate =
            $"Bearer resource_metadata=\"{settings.Value.PublicOrigin}{OAuthEndpoints.ResourceMetadataPath}\"";
        return Task.CompletedTask;
    }
}
