using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Mvc.Testing;

namespace Manhattan.Api.Tests;

/// <summary>The real API, as it runs in production, on a new and empty database.</summary>
public sealed class ApiFactory(PostgresFixture postgres) : WebApplicationFactory<Program>
{
    private readonly string _connectionString = postgres.ConnectionString($"test_{Guid.NewGuid():N}");

    protected override void ConfigureWebHost(IWebHostBuilder builder)
    {
        builder.UseEnvironment("Production");
        builder.UseSetting("ConnectionStrings:App", _connectionString);
        builder.UseSetting("Database:MigrateOnStartup", "true");
    }
}
