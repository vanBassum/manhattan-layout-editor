using Manhattan.Domain.Projects;
using Microsoft.EntityFrameworkCore;

namespace Manhattan.Infrastructure.Persistence;

public sealed class ManhattanDbContext(DbContextOptions<ManhattanDbContext> options) : DbContext(options)
{
    public DbSet<Project> Projects => Set<Project>();

    public DbSet<ProjectVersion> ProjectVersions => Set<ProjectVersion>();

    protected override void OnModelCreating(ModelBuilder modelBuilder) =>
        modelBuilder.ApplyConfigurationsFromAssembly(typeof(ManhattanDbContext).Assembly);
}
