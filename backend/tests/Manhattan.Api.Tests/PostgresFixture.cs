using DotNet.Testcontainers.Builders;
using Manhattan.Infrastructure.Persistence;
using Microsoft.EntityFrameworkCore;
using Npgsql;
using Testcontainers.PostgreSql;

[assembly: AssemblyFixture(typeof(Manhattan.Api.Tests.PostgresFixture))]

namespace Manhattan.Api.Tests;

/// <summary>
/// One PostgreSQL server for the whole test run, started by the first test that needs it; each <see cref="ApiFactory"/> has
/// its own database on it.
/// </summary>
public sealed class PostgresFixture : IAsyncDisposable
{
    private const string Template = "template_test";

    private readonly Lazy<PostgreSqlContainer> _server = new(Start);

    /// <returns>How to connect to a database that does not exist yet.</returns>
    public string NoDatabase() => ConnectionString(_server.Value, NewName());

    /// <returns>How to connect to a new database, with all tables and nothing in them.</returns>
    /// <remarks>A copy is made sooner than that all migrations are done again.</remarks>
    public string NewDatabase()
    {
        var name = NewName();
        using var connection = new NpgsqlConnection(_server.Value.GetConnectionString());
        connection.Open();
        using var command = new NpgsqlCommand($"CREATE DATABASE {name} TEMPLATE {Template}", connection);
        command.ExecuteNonQuery();
        return ConnectionString(_server.Value, name);
    }

    public async ValueTask DisposeAsync()
    {
        if (_server.IsValueCreated)
        {
            await _server.Value.DisposeAsync();
        }
    }

    /// <remarks>Nothing has to survive a test run, so it stays in memory and does not wait for a disk.</remarks>
    private static PostgreSqlContainer Start()
    {
        var server = new PostgreSqlBuilder("postgres:17")
            .WithTmpfsMount("/var/lib/postgresql/data")
            .WithWaitStrategy(Wait.ForUnixContainer().UntilCommandIsCompleted(
                ["pg_isready", "--host", "localhost"], wait => wait.WithInterval(TimeSpan.FromMilliseconds(100))))
            .WithCommand("-c", "fsync=off", "-c", "synchronous_commit=off", "-c", "full_page_writes=off")
            .Build();
        Task.Run(() => server.StartAsync()).GetAwaiter().GetResult();

        // Nobody may be connected to what is copied, so it has no pool that keeps a connection.
        using var database = new ManhattanDbContext(new DbContextOptionsBuilder<ManhattanDbContext>()
            .UseNpgsql($"{ConnectionString(server, Template)};Pooling=false").Options);
        database.Database.Migrate();
        return server;
    }

    private static string NewName() => $"test_{Guid.NewGuid():N}";

    private static string ConnectionString(PostgreSqlContainer server, string database) =>
        new NpgsqlConnectionStringBuilder(server.GetConnectionString()) { Database = database }.ConnectionString;
}
