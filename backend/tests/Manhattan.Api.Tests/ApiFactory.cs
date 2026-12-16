using System.Net.Http.Json;
using System.Text.Json;
using Manhattan.Api.Tests.Access;
using Microsoft.AspNetCore.Authentication.OpenIdConnect;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.AspNetCore.TestHost;
using Microsoft.AspNetCore.WebUtilities;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Primitives;
using ModelContextProtocol.Authentication;
using ModelContextProtocol.Client;
using Npgsql;

namespace Manhattan.Api.Tests;

/// <summary>The real API, as it runs in production, with a sign-in provider of its own.</summary>
/// <param name="connectionString">Left out: a new and empty database.</param>
/// <param name="settings">Settings that are different from those below.</param>
public sealed class ApiFactory(
    PostgresFixture postgres, string? connectionString = null, params (string Key, string Value)[] settings)
    : WebApplicationFactory<Program>
{
    public const string Origin = "https://manhattan.test";

    /// <summary>What the viewer sends along with every change.</summary>
    public const string OwnHeader = "X-Manhattan-Csrf";

    public static readonly Person Owner = new("owner-1", "Owner@Example.com");

    public string ConnectionString { get; } = connectionString ?? postgres.ConnectionString($"test_{Guid.NewGuid():N}");

    internal FakeProvider Provider { get; } = new();

    internal MovableClock Clock { get; } = new();

    protected override void ConfigureWebHost(IWebHostBuilder builder)
    {
        builder.UseEnvironment("Production");
        builder.UseSetting("ConnectionStrings:App", ConnectionString);
        builder.UseSetting("Database:MigrateOnStartup", "true");
        builder.UseSetting("Auth:PublicOrigin", Origin);
        builder.UseSetting("Auth:AllowedEmail", "owner@example.com");
        builder.UseSetting("Auth:Oidc:Authority", FakeProvider.Issuer);
        builder.UseSetting("Auth:Oidc:ClientId", FakeProvider.ClientId);
        builder.UseSetting("Auth:Oidc:ClientSecret", FakeProvider.ClientSecret);
        foreach (var (key, value) in settings)
        {
            builder.UseSetting(key, value);
        }

        builder.ConfigureTestServices(services => services
            .AddSingleton<TimeProvider>(Clock)
            .Configure<OpenIdConnectOptions>(OpenIdConnectDefaults.AuthenticationScheme, options => options.BackchannelHttpHandler = Provider));
    }

    /// <remarks>The pool of each database would otherwise keep its connections, until the server has none left.</remarks>
    public override async ValueTask DisposeAsync()
    {
        await base.DisposeAsync();
        await using var connection = new NpgsqlConnection(ConnectionString);
        NpgsqlConnection.ClearPool(connection);
    }

    /// <summary>A browser with the viewer open, in which nobody is signed in.</summary>
    public HttpClient OpenBrowser()
    {
        var browser = CreateClient(new() { BaseAddress = new(Origin), AllowAutoRedirect = false });
        browser.DefaultRequestHeaders.Add(OwnHeader, "1");
        return browser;
    }

    /// <summary>A browser in which the owner is signed in.</summary>
    public async Task<HttpClient> SignInAsync()
    {
        var browser = OpenBrowser();
        Assert.Equal("/", await SignInAsync(browser, Owner));
        return browser;
    }

    /// <summary>Goes through the whole login, as a browser does.</summary>
    /// <returns>The page where that ends.</returns>
    public async Task<string> SignInAsync(HttpClient browser, Person person, string returnUrl = "/")
    {
        var token = TestContext.Current.CancellationToken;
        var start = await browser.GetAsync($"/api/auth/login?returnUrl={Uri.EscapeDataString(returnUrl)}", token);
        var back = await browser.GetAsync(Provider.SignIn(start.Headers.Location!, person), token);
        return back.Headers.Location!.OriginalString;
    }

    /// <summary>An AI assistant that got permission of the owner, all by itself.</summary>
    public async Task<McpClient> ConnectAssistantAsync()
    {
        var token = TestContext.Current.CancellationToken;
        var browser = await SignInAsync();
        var oauth = new ClientOAuthOptions
        {
            RedirectUri = new("http://localhost:33418/callback"),
            DynamicClientRegistration = new() { ClientName = "Claude" },
            AuthorizationCallbackHandler = async (context, _) =>
            {
                var answer = await AllowAsync(browser, context.AuthorizationUri);
                return new() { Code = answer["code"], State = answer["state"] };
            },
        };
        return await McpClient.CreateAsync(
            new HttpClientTransport(
                new() { Endpoint = new($"{Origin}/api/mcp"), OAuth = oauth },
                CreateClient(new() { BaseAddress = new(Origin), AllowAutoRedirect = false })),
            cancellationToken: token);
    }

    /// <summary>Somebody who is signed in comes at the page where an assistant asks for permission, and gives it.</summary>
    private static async Task<Dictionary<string, StringValues>> AllowAsync(HttpClient browser, Uri page)
    {
        var token = TestContext.Current.CancellationToken;
        Assert.StartsWith($"{Origin}/connect?", page.AbsoluteUri, StringComparison.Ordinal);
        var request = QueryHelpers.ParseQuery(page.Query);
        var allowed = await browser.PostAsJsonAsync(
            $"/api/ai-clients/{request["client_id"]}/allow",
            new
            {
                redirectUri = request["redirect_uri"].ToString(),
                codeChallenge = request["code_challenge"].ToString(),
                state = request["state"].ToString(),
            },
            token);
        var back = new Uri((await allowed.Content.ReadFromJsonAsync<JsonElement>(token)).GetProperty("continueAt").GetString()!);
        Assert.StartsWith($"{request["redirect_uri"]}?", back.AbsoluteUri, StringComparison.Ordinal);
        return QueryHelpers.ParseQuery(back.Query);
    }
}

internal sealed class MovableClock : TimeProvider
{
    private TimeSpan _ahead;

    public void Advance(TimeSpan time) => _ahead += time;

    public override DateTimeOffset GetUtcNow() => base.GetUtcNow() + _ahead;
}
