using Manhattan.Application.Access;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;

namespace Manhattan.Infrastructure.Access;

internal sealed class SessionConfiguration : IEntityTypeConfiguration<Session>
{
    public void Configure(EntityTypeBuilder<Session> builder)
    {
        builder.ToTable("sessions");
        builder.HasKey(session => session.KeyHash);
        builder.HasOne(session => session.Account).WithMany().HasForeignKey(session => session.AccountId);
        builder.Property(session => session.KeyHash).HasColumnName("key_hash");
        builder.Property(session => session.AccountId).HasColumnName("account_id");
        builder.Property(session => session.CreatedAt).HasColumnName("created_at");
        builder.Property(session => session.RenewedAt).HasColumnName("renewed_at");
        builder.Property(session => session.ExpiresAt).HasColumnName("expires_at");
        builder.Property(session => session.IdToken).HasColumnName("id_token");
    }
}
