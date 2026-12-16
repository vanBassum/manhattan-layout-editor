using Manhattan.Application.Access;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;

namespace Manhattan.Infrastructure.Access;

internal sealed class AccountConfiguration : IEntityTypeConfiguration<Account>
{
    public void Configure(EntityTypeBuilder<Account> builder)
    {
        builder.ToTable("accounts");
        builder.HasKey(account => account.Id);
        builder.HasIndex(account => new { account.Issuer, account.Subject }).IsUnique();
        builder.HasIndex(account => account.Email).IsUnique();
        builder.Property(account => account.Id).HasColumnName("id").ValueGeneratedNever();
        builder.Property(account => account.Issuer).HasColumnName("issuer").HasMaxLength(Account.MaxIssuerLength);
        builder.Property(account => account.Subject).HasColumnName("subject").HasMaxLength(Account.MaxSubjectLength);
        builder.Property(account => account.Email).HasColumnName("email").HasMaxLength(Account.MaxEmailLength);
        builder.Property(account => account.Name).HasColumnName("name").HasMaxLength(Account.MaxNameLength);
        builder.Property(account => account.CreatedAt).HasColumnName("created_at");
    }
}
