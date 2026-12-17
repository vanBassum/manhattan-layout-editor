using System.Security.Claims;
using Manhattan.Api.Security;
using Microsoft.AspNetCore.Authentication;
using Microsoft.AspNetCore.Authentication.OpenIdConnect;
using Microsoft.AspNetCore.Http.HttpResults;
using Microsoft.AspNetCore.WebUtilities;
using Microsoft.Extensions.Options;

namespace Manhattan.Api.Access;

internal static class SignInEndpoints
{
    private const string SignedOutPage = "/login?signedOut";

    public static void MapSignIn(this IEndpointRouteBuilder endpoints)
    {
        var auth = endpoints.MapGroup("/api/auth").WithTags("Access");
        auth.MapGet("/me", (ClaimsPrincipal user) => TypedResults.Ok(new Me(user.AccountEmail, user.AccountName)))
            .WithName("GetMe");

        // A page to go to, and not something to fetch.
        auth.MapGet("/login", SignInAsync).AllowAnonymous().RequireRateLimiting(RateLimits.SignIn).ExcludeFromDescription();

        // Also for who is not signed in any more: that browser still has the cookie.
        auth.MapPost("/logout", SignOutAsync).WithName("SignOut").AllowAnonymous().RequireRateLimiting(RateLimits.SignIn);
    }

    private static async Task<IResult> SignInAsync(
        HttpContext context, IOptions<SignInSettings> settings, ILogger<SignInSettings> log, string? returnUrl = null)
    {
        var page = ReturnUrl.Local(returnUrl);
        if (context.User.Identity is { IsAuthenticated: true })
        {
            return Results.Redirect(page);
        }

        if (settings.Value.DevLogin)
        {
            return await DevLogin.SignInAsync(context, page);
        }

        try
        {
            await context.ChallengeAsync(SignInSetup.OidcScheme, new() { RedirectUri = page });
            return Results.Empty;
        }
        catch (InvalidOperationException problem)
        {
            log.LogError(problem, "The sign-in provider cannot be reached");
            return Results.Redirect(SignInProblem.Page(SignInProblem.Unavailable));
        }
    }

    private static async Task<Ok<SignedOut>> SignOutAsync(
        HttpContext context, IOptions<SignInSettings> settings, IOptionsMonitor<OpenIdConnectOptions> options, ILogger<SignInSettings> log)
    {
        var idToken = (await context.AuthenticateAsync()).Properties?.GetString(SessionTicketStore.IdToken);
        await context.SignOutAsync();
        if (idToken is null || settings.Value.DevLogin)
        {
            return TypedResults.Ok(new SignedOut(null));
        }

        var oidc = options.Get(SignInSetup.OidcScheme);
        try
        {
            var provider = await oidc.ConfigurationManager!.GetConfigurationAsync(context.RequestAborted);
            return TypedResults.Ok(new SignedOut(provider.EndSessionEndpoint is { Length: > 0 } end
                ? QueryHelpers.AddQueryString(end, new Dictionary<string, string?>
                {
                    ["id_token_hint"] = idToken,
                    ["client_id"] = oidc.ClientId,
                    ["post_logout_redirect_uri"] = settings.Value.PublicOrigin + SignedOutPage,
                })
                : null));
        }
        catch (InvalidOperationException problem)
        {
            // Here the session is over all the same.
            log.LogError(problem, "The sign-in provider cannot be reached");
            return TypedResults.Ok(new SignedOut(null));
        }
    }
}

internal sealed record Me(string Email, string Name);

/// <param name="ContinueAt">Where to sign out at the provider as well, if it has that.</param>
internal sealed record SignedOut(string? ContinueAt);
