using System.Buffers.Text;
using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Security.Cryptography;
using System.Text;
using System.Text.Json;
using Microsoft.AspNetCore.WebUtilities;
using Npgsql;

namespace Manhattan.Api.Tests.Access;

/// <summary>Connecting an AI assistant step by step, and what goes wrong. McpTests do it with a real MCP client.</summary>
public sealed class AiConnectionTests(PostgresFixture postgres)
{
    private const string RedirectUri = "http://localhost:33418/callback?from=manhattan";
    private const string Verifier = "only-the-assistant-that-asked-knows-this-text";

    private static CancellationToken Token => TestContext.Current.CancellationToken;

    private static string Challenge => Base64Url.EncodeToString(SHA256.HashData(Encoding.ASCII.GetBytes(Verifier)));

    [Fact]
    public async Task Works_until_it_is_revoked()
    {
        await using var api = new ApiFactory(postgres);
        var browser = await api.SignInAsync();
        var token = await ConnectAsync(api, browser);
        Assert.Equal(HttpStatusCode.OK, await UseAsync(api, token));

        var connection = Assert.Single((await browser.GetFromJsonAsync<JsonElement>("/api/ai-connections", Token)).EnumerateArray());
        Assert.Equal("Claude", connection.GetProperty("name").GetString());
        Assert.NotEqual(JsonValueKind.Null, connection.GetProperty("lastUsedAt").ValueKind);

        var revoke = $"/api/ai-connections/{connection.GetProperty("id").GetString()}";
        Assert.Equal(HttpStatusCode.NoContent, (await browser.DeleteAsync(revoke, Token)).StatusCode);
        Assert.Equal(HttpStatusCode.Unauthorized, await UseAsync(api, token));
        Assert.Equal(HttpStatusCode.NotFound, (await browser.DeleteAsync(revoke, Token)).StatusCode);
    }

    [Fact]
    public async Task Expires_by_itself()
    {
        await using var api = new ApiFactory(postgres);
        var token = await ConnectAsync(api, await api.SignInAsync());

        api.Clock.Advance(TimeSpan.FromDays(89));
        Assert.Equal(HttpStatusCode.OK, await UseAsync(api, token));
        api.Clock.Advance(TimeSpan.FromDays(1));
        Assert.Equal(HttpStatusCode.Unauthorized, await UseAsync(api, token));
    }

    [Fact]
    public async Task Ends_when_the_access_of_its_account_is_taken_away()
    {
        await using var before = new ApiFactory(postgres);
        var token = await ConnectAsync(before, await before.SignInAsync());

        await using var after = new ApiFactory(postgres, before.ConnectionString, ("Auth:AllowedEmail", "somebody@example.com"));

        Assert.Equal(HttpStatusCode.Unauthorized, await UseAsync(after, token));
    }

    [Fact]
    public async Task A_token_only_opens_the_mcp_server_and_a_session_does_not()
    {
        await using var api = new ApiFactory(postgres);
        var browser = await api.SignInAsync();
        var token = await ConnectAsync(api, browser);

        // Not the designs over REST, and above all not the connections themselves.
        var assistant = api.OpenBrowser();
        assistant.DefaultRequestHeaders.Authorization = new("Bearer", token);
        Assert.Equal(HttpStatusCode.Unauthorized, (await assistant.GetAsync("/api/projects", Token)).StatusCode);
        Assert.Equal(HttpStatusCode.Unauthorized, (await assistant.GetAsync("/api/ai-connections", Token)).StatusCode);

        Assert.Equal(HttpStatusCode.Unauthorized, (await browser.SendAsync(ListTools(), Token)).StatusCode);
    }

    [Theory]
    [InlineData(null)]
    [InlineData("")]
    [InlineData("manhattan_AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA")]
    public async Task Without_a_valid_token_it_hears_how_to_get_one(string? token)
    {
        await using var api = new ApiFactory(postgres);
        var assistant = api.OpenBrowser();

        var answer = await assistant.SendAsync(ListTools(token), Token);

        Assert.Equal(HttpStatusCode.Unauthorized, answer.StatusCode);
        Assert.Equal(
            $"Bearer resource_metadata=\"{ApiFactory.Origin}/.well-known/oauth-protected-resource/api/mcp\"",
            answer.Headers.WwwAuthenticate.ToString());
        var missing = await assistant.GetAsync("/.well-known/openid-configuration", Token);
        Assert.Equal(HttpStatusCode.NotFound, missing.StatusCode);
    }

    [Fact]
    public async Task A_code_works_once()
    {
        await using var api = new ApiFactory(postgres);
        var browser = await api.SignInAsync();
        var client = await RegisterAsync(api);
        var code = await AllowAsync(browser, client);

        Assert.Equal(HttpStatusCode.OK, (await ExchangeAsync(api, client, code)).StatusCode);

        Assert.Equal("invalid_grant", await ErrorAsync(await ExchangeAsync(api, client, code)));
    }

    [Fact]
    public async Task A_code_works_for_five_minutes()
    {
        await using var api = new ApiFactory(postgres);
        var browser = await api.SignInAsync();
        var client = await RegisterAsync(api);
        var code = await AllowAsync(browser, client);

        api.Clock.Advance(TimeSpan.FromMinutes(5));

        Assert.Equal("invalid_grant", await ErrorAsync(await ExchangeAsync(api, client, code)));
    }

    [Fact]
    public async Task A_stolen_code_is_worthless()
    {
        await using var api = new ApiFactory(postgres);
        var browser = await api.SignInAsync();
        var client = await RegisterAsync(api);
        var other = await RegisterAsync(api);

        async Task RefusedAsync(string byClient, string verifier, string redirectUri)
        {
            var code = await AllowAsync(browser, client);
            Assert.Equal("invalid_grant", await ErrorAsync(await ExchangeAsync(api, byClient, code, verifier, redirectUri)));

            // After an attempt also the real one is refused.
            Assert.Equal("invalid_grant", await ErrorAsync(await ExchangeAsync(api, client, code)));
        }

        await RefusedAsync(client, "a-guess", RedirectUri);
        await RefusedAsync(client, Challenge, RedirectUri);
        await RefusedAsync(other, Verifier, RedirectUri);
        await RefusedAsync(client, Verifier, "https://evil.test/");
    }

    [Fact]
    public async Task Permission_is_only_for_a_known_assistant_at_its_own_address()
    {
        await using var api = new ApiFactory(postgres);
        var browser = await api.SignInAsync();
        var client = await RegisterAsync(api);

        Assert.Equal(HttpStatusCode.NotFound, (await TryAllowAsync(browser, "unknown", RedirectUri, Challenge)).StatusCode);
        Assert.Equal(HttpStatusCode.BadRequest, (await TryAllowAsync(browser, client, "https://evil.test/", Challenge)).StatusCode);
        Assert.Equal(HttpStatusCode.BadRequest, (await TryAllowAsync(browser, client, RedirectUri, "")).StatusCode);
        Assert.Equal(HttpStatusCode.Unauthorized, (await TryAllowAsync(api.OpenBrowser(), client, RedirectUri, Challenge)).StatusCode);
    }

    [Theory]
    [InlineData("""[]""")]
    [InlineData("""[null]""")]
    [InlineData("""["http://evil.test/callback"]""")]
    [InlineData("""["javascript:alert(1)"]""")]
    [InlineData("""["https://assistant.test/callback#fragment"]""")]
    [InlineData("""["https://assistant.test/callback", "/callback"]""")]
    public async Task An_assistant_has_to_come_from_a_safe_address(string redirectUris)
    {
        await using var api = new ApiFactory(postgres);

        var answer = await api.OpenBrowser().PostAsJsonAsync(
            "/api/oauth/register", new { redirect_uris = JsonDocument.Parse(redirectUris).RootElement }, Token);

        Assert.Equal("invalid_redirect_uri", await ErrorAsync(answer));
    }

    [Fact]
    public async Task Of_the_assistants_that_nobody_allowed_only_the_newest_are_kept()
    {
        await using var api = new ApiFactory(postgres);
        var browser = await api.SignInAsync();
        var allowed = await RegisterAsync(api);
        await ExchangeAsync(api, allowed, await AllowAsync(browser, allowed));
        var oldest = await RegisterAsync(api);
        await using (var crowd = NpgsqlDataSource.Create(api.ConnectionString))
        {
            await crowd.CreateCommand("""
                INSERT INTO ai_clients (id, name, redirect_uris, created_at)
                SELECT 'crowd' || k, name, redirect_uris, created_at + k * interval '1 microsecond'
                FROM ai_clients, generate_series(1, 199) k WHERE id = '
                """.TrimEnd() + oldest + "'").ExecuteNonQueryAsync(Token);
        }

        async Task<HttpStatusCode> FindAsync(string client) => (await browser.GetAsync($"/api/ai-clients/{client}", Token)).StatusCode;
        Assert.Equal(HttpStatusCode.OK, await FindAsync(oldest));

        var newest = await RegisterAsync(api);

        Assert.Equal(HttpStatusCode.NotFound, await FindAsync(oldest));
        Assert.Equal((HttpStatusCode.OK, HttpStatusCode.OK), (await FindAsync(allowed), await FindAsync(newest)));
    }

    [Fact]
    public async Task An_assistant_that_nobody_allowed_is_forgotten_after_a_day()
    {
        await using var api = new ApiFactory(postgres);
        var browser = await api.SignInAsync();
        var allowed = await RegisterAsync(api);
        await ExchangeAsync(api, allowed, await AllowAsync(browser, allowed));
        var ignored = await RegisterAsync(api);

        api.Clock.Advance(TimeSpan.FromDays(1.1));
        await RegisterAsync(api);

        browser = await api.SignInAsync();
        Assert.Equal(HttpStatusCode.OK, (await browser.GetAsync($"/api/ai-clients/{allowed}", Token)).StatusCode);
        Assert.Equal(HttpStatusCode.NotFound, (await browser.GetAsync($"/api/ai-clients/{ignored}", Token)).StatusCode);
    }

    private static async Task<string> ConnectAsync(ApiFactory api, HttpClient browser)
    {
        var client = await RegisterAsync(api);
        var answer = await ExchangeAsync(api, client, await AllowAsync(browser, client));
        return (await answer.Content.ReadFromJsonAsync<JsonElement>(Token)).GetProperty("access_token").GetString()!;
    }

    /// <summary>As Claude does it: without our header, and with fields we do not know.</summary>
    private static async Task<string> RegisterAsync(ApiFactory api)
    {
        var answer = await api.CreateClient(new() { BaseAddress = new(ApiFactory.Origin) }).PostAsJsonAsync(
            "/api/oauth/register",
            new { client_name = "Claude", redirect_uris = new[] { RedirectUri }, token_endpoint_auth_method = "none", scope = "x" },
            Token);
        Assert.Equal(HttpStatusCode.Created, answer.StatusCode);
        return (await answer.Content.ReadFromJsonAsync<JsonElement>(Token)).GetProperty("client_id").GetString()!;
    }

    private static async Task<string> AllowAsync(HttpClient browser, string client)
    {
        var answer = await TryAllowAsync(browser, client, RedirectUri, Challenge);
        var back = (await answer.Content.ReadFromJsonAsync<JsonElement>(Token)).GetProperty("continueAt").GetString()!;
        Assert.StartsWith($"{RedirectUri}&code=", back, StringComparison.Ordinal);
        return QueryHelpers.ParseQuery(new Uri(back).Query)["code"].ToString();
    }

    private static Task<HttpResponseMessage> TryAllowAsync(HttpClient browser, string client, string redirectUri, string codeChallenge) =>
        browser.PostAsJsonAsync($"/api/ai-clients/{client}/allow", new { redirectUri, codeChallenge }, Token);

    private static Task<HttpResponseMessage> ExchangeAsync(
        ApiFactory api, string client, string code, string verifier = Verifier, string redirectUri = RedirectUri) =>
        api.CreateClient(new() { BaseAddress = new(ApiFactory.Origin) }).PostAsync(
            "/api/oauth/token",
            new FormUrlEncodedContent(new Dictionary<string, string>
            {
                ["grant_type"] = "authorization_code",
                ["client_id"] = client,
                ["code"] = code,
                ["code_verifier"] = verifier,
                ["redirect_uri"] = redirectUri,
            }),
            Token);

    private static async Task<string?> ErrorAsync(HttpResponseMessage answer)
    {
        Assert.Equal(HttpStatusCode.BadRequest, answer.StatusCode);
        return (await answer.Content.ReadFromJsonAsync<JsonElement>(Token)).GetProperty("error").GetString();
    }

    private static async Task<HttpStatusCode> UseAsync(ApiFactory api, string token) =>
        (await api.CreateClient(new() { BaseAddress = new(ApiFactory.Origin) }).SendAsync(ListTools(token), Token)).StatusCode;

    private static HttpRequestMessage ListTools(string? token = null)
    {
        var request = new HttpRequestMessage(HttpMethod.Post, "/api/mcp")
        {
            Content = JsonContent.Create(new { jsonrpc = "2.0", id = 1, method = "tools/list" }),
        };
        request.Headers.Accept.ParseAdd("application/json, text/event-stream");
        request.Headers.Authorization = token is null ? null : new AuthenticationHeaderValue("Bearer", token);
        return request;
    }
}
