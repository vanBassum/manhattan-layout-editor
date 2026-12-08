using Microsoft.AspNetCore.Authentication;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.AspNetCore.TestHost;
using Microsoft.Extensions.DependencyInjection;

namespace Manhattan.Api.Tests.Infrastructure;

/// <summary>
/// The real API on its own fresh database in the test container, migrated at startup, with everyone signed
/// in as the owner through <see cref="TestAuth"/>. Production configuration unless a test asks for another.
/// </summary>
public sealed class ManhattanApiFactory(PostgresFixture postgres, string environment = "Production") : WebApplicationFactory<Program>
{
    readonly string _database = $"test_{Guid.NewGuid():N}";

    protected override void ConfigureWebHost(IWebHostBuilder builder)
    {
        builder.UseEnvironment(environment);
        builder.UseSetting("ConnectionStrings:App", postgres.ConnectionString(_database));
        builder.UseSetting("Database:MigrateOnStartup", "true");
        builder.ConfigureTestServices(services =>
            services.AddAuthentication(TestAuth.SchemeName).AddScheme<AuthenticationSchemeOptions, TestAuth>(TestAuth.SchemeName, null));
    }
}
