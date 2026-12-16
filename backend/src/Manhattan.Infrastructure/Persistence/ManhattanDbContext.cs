using Manhattan.Application.Access;
using Manhattan.Domain.Projects;
using Microsoft.AspNetCore.DataProtection.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore;

namespace Manhattan.Infrastructure.Persistence;

public sealed class ManhattanDbContext(DbContextOptions<ManhattanDbContext> options)
    : DbContext(options), IDataProtectionKeyContext
{
    public DbSet<Project> Projects => Set<Project>();

    public DbSet<ProjectVersion> ProjectVersions => Set<ProjectVersion>();

    public DbSet<Account> Accounts => Set<Account>();

    public DbSet<Session> Sessions => Set<Session>();

    public DbSet<AiClient> AiClients => Set<AiClient>();

    public DbSet<AiPermission> AiPermissions => Set<AiPermission>();

    public DbSet<AiConnection> AiConnections => Set<AiConnection>();

    public DbSet<DataProtectionKey> DataProtectionKeys => Set<DataProtectionKey>();

    protected override void OnModelCreating(ModelBuilder modelBuilder) =>
        modelBuilder.ApplyConfigurationsFromAssembly(typeof(ManhattanDbContext).Assembly);
}
