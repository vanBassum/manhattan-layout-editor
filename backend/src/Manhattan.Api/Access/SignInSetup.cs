using System.Security.Claims;
using Manhattan.Application.Access;
using Microsoft.AspNetCore.Authentication;
using Microsoft.AspNetCore.Authentication.Cookies;
using Microsoft.AspNetCore.Authentication.OpenIdConnect;
using Microsoft.AspNetCore.Authorization;
using Microsoft.Extensions.Options;
using Microsoft.IdentityModel.Protocols.OpenIdConnect;

namespace Manhattan.Api.Access;

/// <summary>
/// Signing in with OpenID Connect. The backend talks to the provider (Authentik); the browser only gets a cookie with the
/// key of a session, and never a token.
/// </summary>
internal static class SignInSetup
{
    public const string SessionScheme = CookieAuthenticationDefaults.AuthenticationScheme;
    public const string OidcScheme = OpenIdConnectDefaults.AuthenticationScheme;
    public const string CallbackPath = "/api/auth/callback/oidc";

    public static IServiceCollection AddSignIn(
        this IServiceCollection services, IConfiguration configuration, IHostEnvironment environment)
    {
        var section = configuration.GetSection(SignInSettings.Section);
        services.Configure<AccessSettings>(section);
        services.AddOptions<SignInSettings>().Bind(section).ValidateOnStart();
        services.AddSingleton<IValidateOptions<SignInSettings>, SignInSettingsValidator>();

        services.AddSingleton<SessionTicketStore>();
        services.AddOptions<CookieAuthenticationOptions>(SessionScheme)
            .Configure<SessionTicketStore>((options, store) => options.SessionStore = store);

        var secure = !environment.IsDevelopment();
        var authentication = services.AddAuthentication(SessionScheme).AddCookie(SessionScheme, options =>
        {
            // With this prefix the browser only takes the cookie over https, from this very host.
            options.Cookie.Name = secure ? "__Host-manhattan-session" : "manhattan-session";
            options.Cookie.HttpOnly = true;
            options.Cookie.SameSite = SameSiteMode.Strict;
            options.Cookie.SecurePolicy = secure ? CookieSecurePolicy.Always : CookieSecurePolicy.SameAsRequest;
            options.ExpireTimeSpan = Session.IdleTime;
            options.SlidingExpiration = true;

            // The viewer shows the login itself.
            options.Events.OnRedirectToLogin = context => Answer(context, StatusCodes.Status401Unauthorized);
            options.Events.OnRedirectToAccessDenied = context => Answer(context, StatusCodes.Status403Forbidden);
        });
        authentication.AddScheme<AuthenticationSchemeOptions, AiTokenHandler>(AiTokenHandler.SchemeName, null);
        if (!section.GetValue<bool>(nameof(SignInSettings.DevLogin)))
        {
            authentication.AddOpenIdConnect(OidcScheme, options =>
                Configure(options, section.Get<SignInSettings>() ?? new(), secure));
        }

        // Nothing is open, unless it says so itself.
        services.AddAuthorizationBuilder()
            .SetFallbackPolicy(new AuthorizationPolicyBuilder().RequireAuthenticatedUser().Build())
            .AddPolicy(AiTokenHandler.Policy, policy => policy
                .AddAuthenticationSchemes(AiTokenHandler.SchemeName).RequireAuthenticatedUser());
        return services;
    }

    private static void Configure(OpenIdConnectOptions options, SignInSettings settings, bool secure)
    {
        options.Authority = settings.Oidc.Authority;
        options.ClientId = settings.Oidc.ClientId;
        options.ClientSecret = settings.Oidc.ClientSecret;
        options.RequireHttpsMetadata = secure;
        options.CallbackPath = CallbackPath;
        options.SignInScheme = SessionScheme;
        options.ResponseType = OpenIdConnectResponseType.Code;
        options.UsePkce = true;
        options.MapInboundClaims = false;
        options.Scope.Clear();
        options.Scope.Add("openid");
        options.Scope.Add("email");
        options.Scope.Add("profile");

        // The provider sends the browser back with a plain link, for which Lax cookies are enough.
        options.ResponseMode = OpenIdConnectResponseMode.Query;
        foreach (var cookie in new[] { options.CorrelationCookie, options.NonceCookie })
        {
            cookie.SameSite = SameSiteMode.Lax;
            cookie.SecurePolicy = secure ? CookieSecurePolicy.Always : CookieSecurePolicy.SameAsRequest;
        }

        options.Events = new()
        {
            OnRedirectToIdentityProvider = context =>
            {
                context.ProtocolMessage.RedirectUri = settings.PublicOrigin + CallbackPath;
                return Task.CompletedTask;
            },
            OnTokenValidated = context =>
            {
                context.Properties?.SetString(SessionTicketStore.IdToken, context.TokenEndpointResponse?.IdToken);
                return Task.CompletedTask;
            },
            OnTicketReceived = LetInAsync,
            OnAccessDenied = context => StopAsync(context, SignInProblem.Cancelled),
            OnRemoteFailure = context =>
            {
                Log(context.HttpContext).LogWarning(context.Failure, "Signing in failed");
                return StopAsync(context, SignInProblem.Failed);
            },
        };
    }

    /// <summary>The provider says who it is. From here on it is an account of ours, or nobody.</summary>
    private static async Task LetInAsync(TicketReceivedContext context)
    {
        if (Read(context.Principal) is not { } identity)
        {
            await StopAsync(context, SignInProblem.Failed);
            return;
        }

        var admission = context.HttpContext.RequestServices.GetRequiredService<Admission>();
        var result = await admission.AdmitAsync(identity, context.HttpContext.RequestAborted);
        if (result.Account is not { } account)
        {
            Log(context.HttpContext).LogWarning(
                "Refused {Subject} of {Issuer}: {Refusal}", identity.Subject, identity.Issuer, result.Refusal);
            await StopAsync(context, SignInProblem.Of(result.Refusal!.Value));
            return;
        }

        context.Principal = SignedInUser.From(account, SessionScheme);
        context.Properties!.IsPersistent = true;
    }

    private static ExternalIdentity? Read(ClaimsPrincipal? principal) =>
        // The issuer of a claim is the one that the token was checked against.
        principal?.FindFirst("sub") is { Value.Length: > 0 and <= Account.MaxSubjectLength } subject
            ? new(
                subject.Issuer,
                subject.Value,
                principal.FindFirstValue("email"),
                string.Equals(principal.FindFirstValue("email_verified"), "true", StringComparison.OrdinalIgnoreCase),
                principal.FindFirstValue("name"))
            : null;

    private static Task StopAsync<TOptions>(HandleRequestContext<TOptions> context, string problem)
        where TOptions : AuthenticationSchemeOptions
    {
        context.Response.Redirect(SignInProblem.Page(problem));
        context.HandleResponse();
        return Task.CompletedTask;
    }

    private static Task Answer(RedirectContext<CookieAuthenticationOptions> context, int status)
    {
        context.Response.StatusCode = status;
        return Task.CompletedTask;
    }

    private static ILogger Log(HttpContext context) =>
        context.RequestServices.GetRequiredService<ILoggerFactory>().CreateLogger(typeof(SignInSetup));
}
