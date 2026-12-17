using System.Net;

namespace Manhattan.Api.Tests;

public sealed class HealthTests(PostgresFixture postgres)
{
    private static CancellationToken Token => TestContext.Current.CancellationToken;

    [Fact]
    public async Task Makes_its_database_when_there_is_none_and_is_healthy()
    {
        await using var api = new ApiFactory(postgres, postgres.NoDatabase());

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
