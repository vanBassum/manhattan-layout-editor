using System.Text.Json.Serialization;
using Manhattan.Api.Mcp;
using Manhattan.Api.Security;
using Manhattan.Application.Access;
using Manhattan.Domain;
using Microsoft.AspNetCore.Mvc;
using Microsoft.Extensions.Options;

namespace Manhattan.Api.Access;

/// <summary>
/// What an AI assistant itself asks to get connected, as the authorization part of MCP describes it: where to go
/// (RFC 9728 and 8414), introducing itself (RFC 7591), and a token for its code (OAuth 2.1 with PKCE). In between it opens
/// the page /connect of the viewer, which uses <see cref="AiConnectionEndpoints"/>.
/// </summary>
internal static class OAuthEndpoints
{
    public const string ResourceMetadataPath = "/.well-known/oauth-protected-resource" + McpSetup.Path;

    private const string RegisterPath = "/api/oauth/register";
    private const string TokenPath = "/api/oauth/token";
    private const int MaxRequestSize = 16 * 1024;

    public static void MapOAuth(this IEndpointRouteBuilder endpoints)
    {
        var oauth = endpoints.MapGroup("").AllowAnonymous().WithMetadata(new IgnoresCookies()).ExcludeFromDescription();
        oauth.MapGet(ResourceMetadataPath, DescribeResource);
        oauth.MapGet("/.well-known/oauth-protected-resource", DescribeResource);
        oauth.MapGet("/.well-known/oauth-authorization-server", DescribeServer);

        var limited = oauth.MapGroup("")
            .RequireRateLimiting(RateLimits.SignIn).WithMetadata(new RequestSizeLimitAttribute(MaxRequestSize));
        limited.MapPost(RegisterPath, RegisterAsync);
        limited.MapPost(TokenPath, GetTokenAsync);
    }

    private static IResult DescribeResource(IOptions<SignInSettings> settings) => Results.Json(new
    {
        resource = settings.Value.PublicOrigin + McpSetup.Path,
        authorization_servers = new[] { settings.Value.PublicOrigin },
        bearer_methods_supported = new[] { "header" },
        resource_name = "Manhattan Layout Editor",
    });

    private static IResult DescribeServer(IOptions<SignInSettings> settings) => Results.Json(new
    {
        issuer = settings.Value.PublicOrigin,
        authorization_endpoint = settings.Value.PublicOrigin + "/connect",
        registration_endpoint = settings.Value.PublicOrigin + RegisterPath,
        token_endpoint = settings.Value.PublicOrigin + TokenPath,
        response_types_supported = new[] { "code" },
        grant_types_supported = new[] { "authorization_code" },
        code_challenge_methods_supported = new[] { "S256" },
        token_endpoint_auth_methods_supported = new[] { "none" },
    });

    private static async Task<IResult> RegisterAsync(
        Registration request, AiConnections connections, CancellationToken cancellationToken)
    {
        try
        {
            var client = await connections.RegisterAsync(request.ClientName, request.RedirectUris ?? [], cancellationToken);
            return Results.Json(
                new
                {
                    client_id = client.Id,
                    client_id_issued_at = client.CreatedAt.ToUnixTimeSeconds(),
                    client_name = client.Name,
                    redirect_uris = client.RedirectUris,
                    grant_types = new[] { "authorization_code" },
                    response_types = new[] { "code" },
                    token_endpoint_auth_method = "none",
                },
                statusCode: StatusCodes.Status201Created);
        }
        catch (DomainException problem)
        {
            return Refuse("invalid_redirect_uri", problem.Message);
        }
    }

    private static async Task<IResult> GetTokenAsync(
        HttpRequest request, AiConnections connections, CancellationToken cancellationToken)
    {
        if (!request.HasFormContentType)
        {
            return Refuse("invalid_request", "The fields have to be application/x-www-form-urlencoded.");
        }

        var form = await request.ReadFormAsync(cancellationToken);
        if (form["grant_type"] != "authorization_code")
        {
            return Refuse("unsupported_grant_type", "Only authorization_code is possible.");
        }

        try
        {
            var token = await connections.ConnectAsync(
                form["code"].ToString(),
                form["client_id"].ToString(),
                form["redirect_uri"].ToString(),
                form["code_verifier"].ToString(),
                cancellationToken);
            return Results.Json(new
            {
                access_token = token,
                token_type = "Bearer",
                expires_in = (long)AiConnection.Lifetime.TotalSeconds,
            });
        }
        catch (DomainException problem)
        {
            return Refuse("invalid_grant", problem.Message);
        }
    }

    private static IResult Refuse(string error, string description) =>
        Results.Json(new { error, error_description = description }, statusCode: StatusCodes.Status400BadRequest);

    /// <remarks>Assistants send more than this, and that is fine.</remarks>
    [JsonUnmappedMemberHandling(JsonUnmappedMemberHandling.Skip)]
    private sealed record Registration(
        [property: JsonPropertyName("client_name")] string? ClientName = null,
        [property: JsonPropertyName("redirect_uris")] string[]? RedirectUris = null);
}
