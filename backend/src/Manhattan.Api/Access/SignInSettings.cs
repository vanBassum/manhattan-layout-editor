using System.Net.Mail;
using Manhattan.Application.Access;
using Microsoft.Extensions.Options;

namespace Manhattan.Api.Access;

/// <summary>The section "Auth" of the configuration, together with <see cref="AccessSettings"/>.</summary>
internal sealed class SignInSettings
{
    public const string Section = "Auth";

    /// <summary>
    /// Where the browser finds the application: scheme://host[:port]. Addresses that leave the application are made with
    /// this, and never with what a request claims the host to be.
    /// </summary>
    public string PublicOrigin { get; set; } = "";

    public OidcSettings Oidc { get; set; } = new();

    /// <summary>For development only: sign in as the allowed person without a provider and without a password.</summary>
    public bool DevLogin { get; set; }

    internal sealed class OidcSettings
    {
        /// <summary>The issuer, such as https://login.example.com/application/o/manhattan/.</summary>
        public string Authority { get; set; } = "";

        public string ClientId { get; set; } = "";

        public string ClientSecret { get; set; } = "";
    }
}

/// <summary>Checks the settings at startup, so that a mistake shows at once and not when somebody signs in.</summary>
internal sealed class SignInSettingsValidator(IHostEnvironment environment, IOptions<AccessSettings> access)
    : IValidateOptions<SignInSettings>
{
    public ValidateOptionsResult Validate(string? name, SignInSettings settings)
    {
        var problems = new List<string>();
        var secure = !environment.IsDevelopment();
        if (!IsOrigin(settings.PublicOrigin, secure))
        {
            problems.Add($"Auth:PublicOrigin has to be {(secure ? "https" : "http(s)")}://host[:port], without a path.");
        }

        if (!MailAddress.TryCreate(access.Value.AllowedEmail, out var address) || address.Address != access.Value.AllowedEmail)
        {
            problems.Add("Auth:AllowedEmail has to be the e-mail address of who may come in.");
        }

        if (settings.DevLogin && secure)
        {
            problems.Add("Auth:DevLogin lets anybody in without a password, so it only works in Development.");
        }

        if (!settings.DevLogin
            && (!IsUrl(settings.Oidc.Authority, secure) || settings.Oidc.ClientId.Length == 0 || settings.Oidc.ClientSecret.Length == 0))
        {
            problems.Add($"Auth:Oidc needs an Authority ({(secure ? "https" : "http(s)")}), a ClientId and a ClientSecret.");
        }

        return problems.Count == 0 ? ValidateOptionsResult.Success : ValidateOptionsResult.Fail(problems);
    }

    private static bool IsOrigin(string text, bool secure) =>
        IsUrl(text, secure) && text == new Uri(text).GetLeftPart(UriPartial.Authority);

    private static bool IsUrl(string text, bool secure) =>
        Uri.TryCreate(text, UriKind.Absolute, out var url)
        && (url.Scheme == Uri.UriSchemeHttps || (!secure && url.Scheme == Uri.UriSchemeHttp));
}
