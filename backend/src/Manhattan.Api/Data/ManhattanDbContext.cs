using Microsoft.AspNetCore.DataProtection.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore;

namespace Manhattan.Api.Data;

/// <summary>
/// The one database context. Each area maps its own entities with IEntityTypeConfiguration classes in its
/// own folder, so parallel work never edits this file (parallelle-werkpakketten.md §3.5).
/// </summary>
public sealed class ManhattanDbContext(DbContextOptions<ManhattanDbContext> options) : DbContext(options), IDataProtectionKeyContext
{
    public DbSet<DataProtectionKey> DataProtectionKeys => Set<DataProtectionKey>();

    protected override void OnModelCreating(ModelBuilder modelBuilder)
    {
        modelBuilder.Entity<DataProtectionKey>(key =>
        {
            key.ToTable("data_protection_keys");
            key.Property(k => k.Id).HasColumnName("id");
            key.Property(k => k.FriendlyName).HasColumnName("friendly_name");
            key.Property(k => k.Xml).HasColumnName("xml");
        });
        modelBuilder.ApplyConfigurationsFromAssembly(typeof(ManhattanDbContext).Assembly);
    }
}
