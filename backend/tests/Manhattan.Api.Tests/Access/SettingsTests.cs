using System.Net;
using Microsoft.AspNetCore.Hosting;
using Microsoft.Extensions.Options;

namespace Manhattan.Api.Tests.Access;

public sealed class SettingsTests(PostgresFixture postgres)
{
    private static CancellationToken Token => TestContext.Current.CancellationToken;

    [Theory]
    [InlineData("Auth:DevLogin", "true", "only works in Development")]
    [InlineData("Auth:AllowedEmail", "", "Auth:AllowedEmail")]
    [InlineData("Auth:AllowedEmail", "Owner <owner@example.com>", "Auth:AllowedEmail")]
    [InlineData("Auth:PublicOrigin", "http://manhattan.test", "Auth:PublicOrigin")]
    [InlineData("Auth:PublicOrigin", "https://manhattan.test/", "Auth:PublicOrigin")]
    [InlineData("Auth:Oidc:Authority", "http://login.test/", "Auth:Oidc")]
    [InlineData("Auth:Oidc:ClientSecret", "", "Auth:Oidc")]
    public async Task Does_not_start_with_a_setting_that_is_not_safe(string key, string value, string problem)
    {
        await using var api = new ApiFactory(postgres, null, (key, value));

        var refusal = Assert.ThrowsAny<OptionsValidationException>(api.CreateClient);

        Assert.Contains(problem, refusal.Message, StringComparison.Ordinal);
    }

    [Fact]
    public async Task A_developer_signs_in_without_a_provider()
    {
        await using var api = new ApiFactory(postgres).WithWebHostBuilder(builder => builder
            .UseEnvironment("Development").UseSetting("Auth:DevLogin", "true").UseSetting("AllowedHosts", "*"));
        var browser = api.CreateClient(new() { BaseAddress = new("http://localhost"), AllowAutoRedirect = false });

        var login = await browser.GetAsync("/api/auth/login?returnUrl=/projects/1", Token);

        Assert.Equal("/projects/1", login.Headers.Location?.OriginalString);
        Assert.Equal(HttpStatusCode.OK, (await browser.GetAsync("/api/auth/me", Token)).StatusCode);
    }
}
