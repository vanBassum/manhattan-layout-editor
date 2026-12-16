using Npgsql;
using Testcontainers.PostgreSql;

[assembly: AssemblyFixture(typeof(Manhattan.Api.Tests.PostgresFixture))]

namespace Manhattan.Api.Tests;

/// <summary>One PostgreSQL server for the whole test run; each <see cref="ApiFactory"/> has its own database on it.</summary>
public sealed class PostgresFixture : IAsyncLifetime
{
    private readonly PostgreSqlContainer _container = new PostgreSqlBuilder("postgres:17").Build();

    public string ConnectionString(string database) =>
        new NpgsqlConnectionStringBuilder(_container.GetConnectionString()) { Database = database }.ConnectionString;

    public async ValueTask InitializeAsync() => await _container.StartAsync();

    public async ValueTask DisposeAsync() => await _container.DisposeAsync();
}
