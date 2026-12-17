using System.Buffers.Text;
using System.Net;
using System.Net.Http.Json;
using System.Security.Cryptography;
using System.Text;
using Microsoft.AspNetCore.WebUtilities;
using Microsoft.IdentityModel.JsonWebTokens;
using Microsoft.IdentityModel.Tokens;

namespace Manhattan.Api.Tests.Access;

public sealed record Person(string Subject, string? Email, bool EmailVerified = true);

/// <summary>A sign-in provider that speaks OpenID Connect like Authentik, and is as strict about it.</summary>
internal sealed class FakeProvider : HttpMessageHandler
{
    public const string Issuer = "https://login.test/application/o/manhattan/";
    public const string ClientId = "manhattan";
    public const string ClientSecret = "only-the-backend-knows";

    // A key takes longer to make than most tests take, and every provider may have the same.
    private static readonly RsaSecurityKey Key = NewKey();
    private static readonly RsaSecurityKey ForgedKey = NewKey();

    private readonly Dictionary<string, (Dictionary<string, string> Request, Person Person)> _codes = [];

    public bool IsDown { get; set; }

    /// <summary>When set, it signs with another key than the one it says it has.</summary>
    public bool IsForged { get; set; }

    /// <summary>What the login page does once the person has signed in.</summary>
    /// <returns>Where it sends the browser.</returns>
    public Uri SignIn(Uri page, Person person)
    {
        var request = Read(page);
        var code = Guid.NewGuid().ToString("N");
        _codes.Add(code, (request, person));
        return Back(request, "code", code);
    }

    /// <summary>The person chooses not to sign in.</summary>
    public static Uri Cancel(Uri page) => Back(Read(page), "error", "access_denied");

    protected override async Task<HttpResponseMessage> SendAsync(HttpRequestMessage request, CancellationToken cancellationToken)
    {
        if (IsDown)
        {
            throw new HttpRequestException("Connection refused");
        }

        return request.RequestUri!.AbsoluteUri[Issuer.Length..] switch
        {
            ".well-known/openid-configuration" => Answer(new
            {
                issuer = Issuer,
                authorization_endpoint = "https://login.test/application/o/authorize/",
                token_endpoint = Issuer + "token",
                jwks_uri = Issuer + "jwks",
                end_session_endpoint = Issuer + "end-session/",
            }),
            "jwks" => Answer(new { keys = new[] { PublicKey() } }),
            "token" => Exchange(QueryHelpers.ParseQuery(await request.Content!.ReadAsStringAsync(cancellationToken))
                .ToDictionary(field => field.Key, field => field.Value.ToString())),
            _ => new(HttpStatusCode.NotFound),
        };
    }

    private static Dictionary<string, string> Read(Uri page)
    {
        Assert.StartsWith("https://login.test/application/o/authorize/?", page.AbsoluteUri, StringComparison.Ordinal);
        var request = QueryHelpers.ParseQuery(page.Query).ToDictionary(field => field.Key, field => field.Value.ToString());
        Assert.Equal(ClientId, request["client_id"]);
        Assert.Equal("code", request["response_type"]);
        Assert.Equal("S256", request["code_challenge_method"]);
        Assert.Equal("openid email profile", request["scope"]);
        Assert.Equal($"{ApiFactory.Origin}/api/auth/callback/oidc", request["redirect_uri"]);
        return request;
    }

    private static Uri Back(Dictionary<string, string> request, string name, string value) => new(QueryHelpers.AddQueryString(
        request["redirect_uri"], new Dictionary<string, string?> { [name] = value, ["state"] = request["state"] }));

    private HttpResponseMessage Exchange(Dictionary<string, string> form)
    {
        Assert.Equal(ClientSecret, form["client_secret"]);
        Assert.True(_codes.Remove(form["code"], out var login));
        Assert.Equal(login.Request["redirect_uri"], form["redirect_uri"]);
        Assert.Equal(
            login.Request["code_challenge"],
            Base64Url.EncodeToString(SHA256.HashData(Encoding.ASCII.GetBytes(form["code_verifier"]))));

        var claims = new Dictionary<string, object>
        {
            ["sub"] = login.Person.Subject,
            ["name"] = "The Owner",
            ["nonce"] = login.Request["nonce"],
            ["email_verified"] = login.Person.EmailVerified,
        };
        if (login.Person.Email is { } email)
        {
            claims["email"] = email;
        }

        var key = IsForged ? ForgedKey : Key;
        return Answer(new
        {
            access_token = "for-the-provider-itself",
            token_type = "Bearer",
            id_token = new JsonWebTokenHandler().CreateToken(new SecurityTokenDescriptor
            {
                Issuer = Issuer,
                Audience = ClientId,
                Expires = DateTime.UtcNow.AddMinutes(5),
                Claims = claims,
                SigningCredentials = new(key, SecurityAlgorithms.RsaSha256),
            }),
        });
    }

    /// <remarks>As numbers, as tests that run at the same time may not sign with one and the same object.</remarks>
    private static RsaSecurityKey NewKey()
    {
        using var rsa = RSA.Create(2048);
        return new(rsa.ExportParameters(includePrivateParameters: true)) { KeyId = "1" };
    }

    private static object PublicKey()
    {
        var key = JsonWebKeyConverter.ConvertFromRSASecurityKey(Key);
        return new { kty = key.Kty, kid = key.Kid, use = "sig", n = key.N, e = key.E };
    }

    private static HttpResponseMessage Answer(object content) => new(HttpStatusCode.OK) { Content = JsonContent.Create(content) };
}
