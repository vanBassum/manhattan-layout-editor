using Manhattan.Domain.Designs;
using Manhattan.Domain.Projects;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.ChangeTracking;
using Microsoft.EntityFrameworkCore.Metadata.Builders;

namespace Manhattan.Infrastructure.Projects;

internal sealed class ProjectVersionConfiguration : IEntityTypeConfiguration<ProjectVersion>
{
    public void Configure(EntityTypeBuilder<ProjectVersion> builder)
    {
        builder.ToTable("project_versions");
        // The second of two changes made on the same version gets a number that is taken, and fails on this key.
        builder.HasKey(version => new { version.ProjectId, version.Number });
        builder.HasOne<Project>().WithMany().HasForeignKey(version => version.ProjectId);
        builder.Property(version => version.ProjectId).HasColumnName("project_id");
        builder.Property(version => version.Number).HasColumnName("number").ValueGeneratedNever();
        builder.Property(version => version.Parent).HasColumnName("parent");
        builder.Property(version => version.Summary).HasColumnName("summary").HasMaxLength(ProjectVersion.MaxSummaryLength);
        builder.Property(version => version.CreatedAt).HasColumnName("created_at");
        builder.Property(version => version.Design).HasColumnName("design").HasColumnType("jsonb")
            .HasConversion(
                design => StoredDesign.Write(design),
                json => StoredDesign.Read(json),
                // A design never changes, so it needs no copy to compare with later.
                new ValueComparer<Design>((a, b) => ReferenceEquals(a, b), design => 0, design => design));
    }
}
