using System.Net;

namespace Manhattan.Api.Tests;

public sealed class HealthTests(PostgresFixture postgres)
{
    private static CancellationToken Token => TestContext.Current.CancellationToken;

    [Fact]
    public async Task Is_healthy_with_a_database()
    {
        await using var api = new ApiFactory(postgres);

        var response = await api.CreateClient().GetAsync("/api/health", Token);

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
    }

    [Fact]
    public async Task An_unknown_api_path_is_not_found()
    {
        await using var api = new ApiFactory(postgres);

        var response = await (await api.SignInAsync()).GetAsync("/api/nothing-here", Token);

        Assert.Equal(HttpStatusCode.NotFound, response.StatusCode);
        Assert.Equal("application/problem+json", response.Content.Headers.ContentType?.MediaType);
    }
}
