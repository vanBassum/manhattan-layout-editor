using System.Net;
using System.Net.Http.Json;
using Manhattan.Api.Data;
using Manhattan.Api.Tests.Infrastructure;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;

namespace Manhattan.Api.Tests.Health;

public sealed class HealthTests(PostgresFixture postgres)
{
    [Fact]
    public async Task Health_is_ok_after_migrating_a_fresh_database()
    {
        await using var factory = new ManhattanApiFactory(postgres);
        using var client = factory.CreateClient();

        var response = await client.GetAsync("/api/health", TestContext.Current.CancellationToken);

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        var body = await response.Content.ReadFromJsonAsync<HealthBody>(TestContext.Current.CancellationToken);
        Assert.Equal("ok", body?.Status);

        await using var scope = factory.Services.CreateAsyncScope();
        var applied = await scope.ServiceProvider.GetRequiredService<ManhattanDbContext>().Database.GetAppliedMigrationsAsync(TestContext.Current.CancellationToken);
        Assert.Contains(applied, m => m.EndsWith("_WP0_Initial", StringComparison.Ordinal));
    }

    sealed record HealthBody(string Status);
}
