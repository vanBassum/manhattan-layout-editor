using System.Net;
using System.Net.Http.Json;
using System.Text.RegularExpressions;
using Manhattan.Api.Tests.Projects;
using Microsoft.AspNetCore.Routing;
using Microsoft.Extensions.DependencyInjection;

namespace Manhattan.Api.Tests.Access;

public sealed class ProtectionTests(PostgresFixture postgres)
{
    private static CancellationToken Token => TestContext.Current.CancellationToken;

    /// <summary>Everything that works without being signed in. Anything new is closed, unless it is added here.</summary>
    private static readonly string[] Open =
    [
        "GET /api/health",
        "GET /api/auth/login",
        "POST /api/auth/logout",
        "POST /api/oauth/register",
        "POST /api/oauth/token",
        "GET /.well-known/oauth-protected-resource",
        "GET /.well-known/oauth-protected-resource/api/mcp",
        "GET /.well-known/oauth-authorization-server",
        "GET /.well-known/{**path}",
        "GET {*path:nonfile}",
    ];

    [Fact]
    public async Task Everything_is_closed_unless_it_has_to_be_open()
    {
        await using var api = new ApiFactory(postgres);
        var browser = api.OpenBrowser();
        var closed = new List<string>();
        var open = new List<string>();

        foreach (var endpoint in api.Services.GetRequiredService<EndpointDataSource>().Endpoints.OfType<RouteEndpoint>())
        {
            var methods = endpoint.Metadata.GetMetadata<HttpMethodMetadata>()?.HttpMethods ?? ["GET"];
            foreach (var method in methods.Where(method => method != "HEAD"))
            {
                var pattern = endpoint.RoutePattern.RawText!;
                var path = Regex.Replace(pattern.Replace("{id:guid}", $"{Guid.NewGuid()}", StringComparison.Ordinal), "{[^}]*}", "1");
                using var answer = await browser.SendAsync(
                    new(new(method), $"/{path.TrimStart('/')}") { Content = method == "GET" ? null : JsonContent.Create(new { }) },
                    HttpCompletionOption.ResponseHeadersRead,
                    Token);
                (answer.StatusCode == HttpStatusCode.Unauthorized ? closed : open).Add($"{method} {pattern}");
            }
        }

        Assert.Equal(Open.Order(), open.Order());
        Assert.Contains("GET /api/events", closed);
        Assert.Contains("GET /api/projects/{id:guid}/schematic.png", closed);
        Assert.Contains("POST /api/projects/{id:guid}/draft/board", closed);
        Assert.Contains("POST /api/mcp/", closed);
        Assert.True(closed.Count > 20, string.Join('\n', closed));
    }

    [Theory]
    [InlineData(null, null, null)]
    [InlineData("0", null, null)]
    [InlineData("1", "https://evil.test", null)]
    [InlineData("1", "null", null)]
    [InlineData("1", null, "cross-site")]
    [InlineData("1", ApiFactory.Origin, "same-site")]
    public async Task Another_site_cannot_use_the_session(string? header, string? origin, string? site)
    {
        await using var api = new ApiFactory(postgres);
        var browser = await api.SignInAsync();
        browser.DefaultRequestHeaders.Remove(ApiFactory.OwnHeader);
        var request = new HttpRequestMessage(HttpMethod.Post, "/api/projects") { Content = JsonContent.Create(new { name = "Test" }) };
        foreach (var (name, value) in new[] { (ApiFactory.OwnHeader, header), ("Origin", origin), ("Sec-Fetch-Site", site) })
        {
            if (value is not null)
            {
                request.Headers.Add(name, value);
            }
        }

        Assert.Equal(HttpStatusCode.Forbidden, (await browser.SendAsync(request, Token)).StatusCode);

        Assert.Equal("[]", await browser.GetStringAsync("/api/projects", Token));
    }

    [Fact]
    public async Task Nobody_gets_more_attempts_by_saying_to_come_from_elsewhere()
    {
        await using var api = new ApiFactory(postgres);
        var browser = api.OpenBrowser();
        async Task<HttpStatusCode> AttemptFromAsync(string address)
        {
            var request = new HttpRequestMessage(HttpMethod.Get, "/api/auth/login");
            request.Headers.Add("X-Forwarded-For", address);
            return (await browser.SendAsync(request, Token)).StatusCode;
        }

        for (var k = 1; k <= 20; k++)
        {
            Assert.Equal(HttpStatusCode.Redirect, await AttemptFromAsync($"203.0.113.{k}"));
        }

        Assert.Equal(HttpStatusCode.TooManyRequests, await AttemptFromAsync("203.0.113.99"));
    }

    [Fact]
    public async Task The_viewer_itself_can_make_changes()
    {
        await using var api = new ApiFactory(postgres);
        var browser = await api.SignInAsync();
        browser.DefaultRequestHeaders.Add("Origin", ApiFactory.Origin);
        browser.DefaultRequestHeaders.Add("Sec-Fetch-Site", "same-origin");

        await ProjectClient.CreateAsync(browser);
    }

    [Theory]
    [InlineData(false)]
    [InlineData(true)]
    public async Task Who_is_signed_out_hears_of_no_more_changes(bool byItself)
    {
        await using var api = new ApiFactory(postgres);
        var viewer = await api.SignInAsync();
        await using var assistant = await api.ConnectAssistantAsync();
        Task ChangeAsync() => assistant.CallToolAsync(
            "create_project", new Dictionary<string, object?> { ["name"] = "Test" }, cancellationToken: Token).AsTask();
        using var events = new StreamReader(await viewer.GetStreamAsync("/api/events", Token));
        async Task<string?> NextAsync()
        {
            var line = await events.ReadLineAsync(Token).AsTask().WaitAsync(TimeSpan.FromSeconds(10), Token);
            return line is null || line.StartsWith("data: ", StringComparison.Ordinal) ? line : await NextAsync();
        }

        Assert.Equal("""data: {"projectId":null}""", await NextAsync());
        await ChangeAsync();
        Assert.StartsWith("""data: {"projectId":"0""", await NextAsync(), StringComparison.Ordinal);

        if (byItself)
        {
            api.Clock.Advance(TimeSpan.FromHours(8.1));
        }
        else
        {
            await viewer.PostAsync("/api/auth/logout", null, Token);
        }

        await ChangeAsync();

        Assert.Null(await NextAsync());
    }

    [Fact]
    public async Task Answers_are_not_kept_and_not_framed()
    {
        await using var api = new ApiFactory(postgres);
        var project = await ProjectClient.CreateAsync(await api.SignInAsync());

        var answer = await (await api.SignInAsync()).GetAsync($"/api/projects/{project.Id}/schematic.png", Token);

        Assert.Equal(HttpStatusCode.OK, answer.StatusCode);
        Assert.Equal("no-store", answer.Headers.CacheControl?.ToString());
        Assert.Equal("DENY", Assert.Single(answer.Headers.GetValues("X-Frame-Options")));
        Assert.Equal("nosniff", Assert.Single(answer.Headers.GetValues("X-Content-Type-Options")));
        Assert.Contains("default-src 'none'", Assert.Single(answer.Headers.GetValues("Content-Security-Policy")), StringComparison.Ordinal);
        Assert.True(answer.Headers.Contains("Strict-Transport-Security"));
    }
}
