using System.Net;
using System.Net.Http.Json;
using System.Text.Json;

namespace Manhattan.Api.Tests.Access;

public sealed class SignInTests(PostgresFixture postgres)
{
    private static CancellationToken Token => TestContext.Current.CancellationToken;

    [Fact]
    public async Task Signs_in_and_out()
    {
        await using var api = new ApiFactory(postgres);
        var browser = api.OpenBrowser();
        Assert.Equal(HttpStatusCode.Unauthorized, await MeAsync(browser));

        Assert.Equal("/projects/1?version=2", await api.SignInAsync(browser, ApiFactory.Owner, "/projects/1?version=2"));
        var me = await browser.GetFromJsonAsync<JsonElement>("/api/auth/me", Token);
        Assert.Equal("""{"email":"owner@example.com","name":"The Owner"}""", me.GetRawText());

        // It also says where to sign out at the provider, and how to get back.
        var end = (await (await browser.PostAsync("/api/auth/logout", null, Token)).Content.ReadFromJsonAsync<JsonElement>(Token))
            .GetProperty("continueAt").GetString();
        Assert.StartsWith($"{FakeProvider.Issuer}end-session/?id_token_hint=ey", end, StringComparison.Ordinal);
        Assert.EndsWith("&client_id=manhattan&post_logout_redirect_uri=https%3A%2F%2Fmanhattan.test%2Flogin%3FsignedOut", end, StringComparison.Ordinal);
        Assert.Equal(HttpStatusCode.Unauthorized, await MeAsync(browser));
    }

    [Fact]
    public async Task The_cookie_is_only_for_this_site_and_is_worthless_after_signing_out()
    {
        await using var api = new ApiFactory(postgres);
        var browser = api.OpenBrowser();
        var start = await browser.GetAsync("/api/auth/login", Token);
        var back = await browser.GetAsync(api.Provider.SignIn(start.Headers.Location!, ApiFactory.Owner), Token);

        var cookie = back.Headers.GetValues("Set-Cookie").Single(value => value.StartsWith("__Host-manhattan-session=", StringComparison.Ordinal));
        Assert.EndsWith("; path=/; secure; samesite=strict; httponly", cookie, StringComparison.Ordinal);

        var copy = api.OpenBrowser();
        copy.DefaultRequestHeaders.Add("Cookie", cookie.Split(';')[0]);
        Assert.Equal(HttpStatusCode.OK, await MeAsync(copy));
        await browser.PostAsync("/api/auth/logout", null, Token);
        Assert.Equal(HttpStatusCode.Unauthorized, await MeAsync(copy));
    }

    [Theory]
    [InlineData("somebody@example.com", true, "not_allowed")]
    [InlineData("owner@example.com.evil.test", true, "not_allowed")]
    [InlineData("owner@example.com", false, "email_unverified")]
    [InlineData(null, true, "email_unverified")]
    public async Task Refuses_everybody_else(string? email, bool verified, string problem)
    {
        await using var api = new ApiFactory(postgres);
        var browser = api.OpenBrowser();

        Assert.Equal($"/login?error={problem}", await api.SignInAsync(browser, new("other-1", email, verified)));

        Assert.Equal(HttpStatusCode.Unauthorized, await MeAsync(browser));
    }

    [Fact]
    public async Task Refuses_who_gets_the_address_of_the_owner_later()
    {
        await using var api = new ApiFactory(postgres);
        await api.SignInAsync();
        var browser = api.OpenBrowser();

        Assert.Equal("/login?error=email_in_use", await api.SignInAsync(browser, ApiFactory.Owner with { Subject = "other-1" }));

        Assert.Equal(HttpStatusCode.Unauthorized, await MeAsync(browser));
    }

    [Fact]
    public async Task Stays_signed_in_after_a_restart_but_not_when_access_is_taken_away()
    {
        await using var before = new ApiFactory(postgres);
        var browser = before.OpenBrowser();
        var start = await browser.GetAsync("/api/auth/login", Token);
        var back = await browser.GetAsync(before.Provider.SignIn(start.Headers.Location!, ApiFactory.Owner), Token);
        var cookie = back.Headers.GetValues("Set-Cookie").Single(value => value.Contains("-session=", StringComparison.Ordinal)).Split(';')[0];

        async Task<HttpStatusCode> AfterRestartAsync(string allowed)
        {
            await using var after = new ApiFactory(postgres, before.ConnectionString, ("Auth:AllowedEmail", allowed));
            var same = after.OpenBrowser();
            same.DefaultRequestHeaders.Add("Cookie", cookie);
            return await MeAsync(same);
        }

        Assert.Equal(HttpStatusCode.OK, await AfterRestartAsync("owner@example.com"));
        Assert.Equal(HttpStatusCode.Unauthorized, await AfterRestartAsync("somebody@example.com"));

        // Also signing in again does not help.
        await using var other = new ApiFactory(postgres, before.ConnectionString, ("Auth:AllowedEmail", "somebody@example.com"));
        Assert.Equal("/login?error=not_allowed", await other.SignInAsync(other.OpenBrowser(), ApiFactory.Owner));
    }

    [Fact]
    public async Task A_session_ends_when_it_is_not_used()
    {
        await using var api = new ApiFactory(postgres);
        var browser = await api.SignInAsync();

        api.Clock.Advance(TimeSpan.FromHours(7.9));
        Assert.Equal(HttpStatusCode.OK, await MeAsync(browser));
        api.Clock.Advance(TimeSpan.FromHours(7.9));
        Assert.Equal(HttpStatusCode.OK, await MeAsync(browser));
        api.Clock.Advance(TimeSpan.FromHours(8.1));
        Assert.Equal(HttpStatusCode.Unauthorized, await MeAsync(browser));
    }

    [Fact]
    public async Task A_session_ends_after_a_week_however_much_it_is_used()
    {
        await using var api = new ApiFactory(postgres);
        var browser = await api.SignInAsync();

        for (var day = 0; day < 7; day++)
        {
            for (var quarter = 0; quarter < 4; quarter++)
            {
                Assert.Equal(HttpStatusCode.OK, await MeAsync(browser));
                api.Clock.Advance(TimeSpan.FromHours(6));
            }
        }

        Assert.Equal(HttpStatusCode.Unauthorized, await MeAsync(browser));
    }

    [Fact]
    public async Task Says_why_signing_in_did_not_work()
    {
        await using var api = new ApiFactory(postgres);
        var browser = api.OpenBrowser();
        async Task<Uri> StartAsync() => (await browser.GetAsync("/api/auth/login", Token)).Headers.Location!;
        async Task<string> EndAsync(HttpClient client, Uri back) => (await client.GetAsync(back, Token)).Headers.Location!.OriginalString;

        Assert.Equal("/login?error=cancelled", await EndAsync(browser, FakeProvider.Cancel(await StartAsync())));

        // A login that somebody else started, to have their account used here.
        Assert.Equal("/login?error=failed", await EndAsync(api.OpenBrowser(), api.Provider.SignIn(await StartAsync(), ApiFactory.Owner)));

        api.Provider.IsForged = true;
        Assert.Equal("/login?error=failed", await EndAsync(browser, api.Provider.SignIn(await StartAsync(), ApiFactory.Owner)));
        Assert.Equal(HttpStatusCode.Unauthorized, await MeAsync(browser));
    }

    [Fact]
    public async Task Says_so_when_the_provider_is_down()
    {
        await using var api = new ApiFactory(postgres);
        api.Provider.IsDown = true;

        var start = await api.OpenBrowser().GetAsync("/api/auth/login", Token);

        Assert.Equal("/login?error=unavailable", start.Headers.Location?.OriginalString);
    }

    [Fact]
    public async Task Signs_out_here_also_when_the_provider_is_down()
    {
        await using var before = new ApiFactory(postgres);
        var browser = before.OpenBrowser();
        var start = await browser.GetAsync("/api/auth/login", Token);
        var back = await browser.GetAsync(before.Provider.SignIn(start.Headers.Location!, ApiFactory.Owner), Token);
        var cookies = back.Headers.GetValues("Set-Cookie").Select(cookie => cookie.Split(';')[0]).Where(cookie => !cookie.EndsWith('='));

        // It started again, so it does not know the provider yet.
        await using var after = new ApiFactory(postgres, before.ConnectionString);
        after.Provider.IsDown = true;
        var same = after.CreateClient(new() { BaseAddress = new(ApiFactory.Origin), AllowAutoRedirect = false, HandleCookies = false });
        same.DefaultRequestHeaders.Add(ApiFactory.OwnHeader, "1");
        same.DefaultRequestHeaders.Add("Cookie", string.Join("; ", cookies));
        Assert.Equal(HttpStatusCode.OK, (await same.GetAsync("/api/auth/me", Token)).StatusCode);

        var answer = await same.PostAsync("/api/auth/logout", null, Token);

        Assert.Equal("""{"continueAt":null}""", await answer.Content.ReadAsStringAsync(Token));
        Assert.Equal(HttpStatusCode.Unauthorized, (await same.GetAsync("/api/auth/me", Token)).StatusCode);
    }

    [Theory]
    [InlineData("https://evil.test/")]
    [InlineData("//evil.test/")]
    [InlineData("/\\evil.test/")]
    [InlineData("/\t/evil.test/")]
    [InlineData("/api/auth/login")]
    [InlineData("")]
    public async Task Never_ends_up_at_another_site(string returnUrl)
    {
        await using var api = new ApiFactory(postgres);

        Assert.Equal("/", await api.SignInAsync(api.OpenBrowser(), ApiFactory.Owner, returnUrl));
    }

    [Fact]
    public async Task Does_not_believe_the_host_of_a_request()
    {
        await using var api = new ApiFactory(postgres);
        var request = new HttpRequestMessage(HttpMethod.Get, "/api/auth/login") { Headers = { Host = "evil.test" } };

        var start = await api.OpenBrowser().SendAsync(request, Token);

        // The provider refuses any other address to come back to.
        api.Provider.SignIn(start.Headers.Location!, ApiFactory.Owner);
    }

    [Fact]
    public async Task Slows_down_who_keeps_trying()
    {
        await using var api = new ApiFactory(postgres);
        var browser = api.OpenBrowser();

        for (var attempt = 1; attempt <= 20; attempt++)
        {
            Assert.Equal(HttpStatusCode.Redirect, (await browser.GetAsync("/api/auth/login", Token)).StatusCode);
        }

        Assert.Equal(HttpStatusCode.TooManyRequests, (await browser.GetAsync("/api/auth/login", Token)).StatusCode);
    }

    private static async Task<HttpStatusCode> MeAsync(HttpClient browser) =>
        (await browser.GetAsync("/api/auth/me", Token)).StatusCode;
}
