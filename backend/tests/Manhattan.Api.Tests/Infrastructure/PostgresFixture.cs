using Npgsql;
using Testcontainers.PostgreSql;

[assembly: AssemblyFixture(typeof(Manhattan.Api.Tests.Infrastructure.PostgresFixture))]

namespace Manhattan.Api.Tests.Infrastructure;

/// <summary>
/// One PostgreSQL 17 container for the whole test run, the version that runs in production.
/// Each <see cref="ManhattanApiFactory"/> makes its own database in it.
/// </summary>
public sealed class PostgresFixture : IAsyncLifetime
{
    readonly PostgreSqlContainer _container = new PostgreSqlBuilder("postgres:17").Build();

    public string ConnectionString(string database) =>
        new NpgsqlConnectionStringBuilder(_container.GetConnectionString()) { Database = database }.ConnectionString;

    public async ValueTask InitializeAsync() => await _container.StartAsync();

    public async ValueTask DisposeAsync() => await _container.DisposeAsync();
}
