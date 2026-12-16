using Manhattan.Domain.Projects;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;

namespace Manhattan.Infrastructure.Projects;

internal sealed class ProjectConfiguration : IEntityTypeConfiguration<Project>
{
    public void Configure(EntityTypeBuilder<Project> builder)
    {
        builder.ToTable("projects");
        builder.HasKey(project => project.Id);
        builder.Property(project => project.Id).HasColumnName("id").ValueGeneratedNever();
        builder.Property(project => project.Name).HasColumnName("name")
            .HasConversion(name => name.Value, value => ProjectName.Parse(value))
            .HasMaxLength(ProjectName.MaxLength);
        builder.Property(project => project.CreatedAt).HasColumnName("created_at");
    }
}
