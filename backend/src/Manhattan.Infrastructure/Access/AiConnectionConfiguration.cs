using Manhattan.Application.Access;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;

namespace Manhattan.Infrastructure.Access;

internal sealed class AiConnectionConfiguration :
    IEntityTypeConfiguration<AiClient>, IEntityTypeConfiguration<AiPermission>, IEntityTypeConfiguration<AiConnection>
{
    public void Configure(EntityTypeBuilder<AiClient> builder)
    {
        builder.ToTable("ai_clients");
        builder.HasKey(client => client.Id);
        builder.Property(client => client.Id).HasColumnName("id");
        builder.Property(client => client.Name).HasColumnName("name").HasMaxLength(AiClient.MaxNameLength);
        builder.Property(client => client.RedirectUris).HasColumnName("redirect_uris");
        builder.Property(client => client.CreatedAt).HasColumnName("created_at");
    }

    public void Configure(EntityTypeBuilder<AiPermission> builder)
    {
        builder.ToTable("ai_permissions");
        builder.HasKey(permission => permission.CodeHash);
        builder.HasOne<AiClient>().WithMany().HasForeignKey(permission => permission.ClientId);
        builder.HasOne<Account>().WithMany().HasForeignKey(permission => permission.AccountId);
        builder.Property(permission => permission.CodeHash).HasColumnName("code_hash");
        builder.Property(permission => permission.ClientId).HasColumnName("client_id");
        builder.Property(permission => permission.AccountId).HasColumnName("account_id");
        builder.Property(permission => permission.RedirectUri).HasColumnName("redirect_uri").HasMaxLength(AiClient.MaxRedirectUriLength);
        builder.Property(permission => permission.Challenge).HasColumnName("challenge");
        builder.Property(permission => permission.ExpiresAt).HasColumnName("expires_at");
    }

    public void Configure(EntityTypeBuilder<AiConnection> builder)
    {
        builder.ToTable("ai_connections");
        builder.HasKey(connection => connection.Id);
        builder.HasIndex(connection => connection.TokenHash).IsUnique();
        builder.HasOne(connection => connection.Client).WithMany().HasForeignKey(connection => connection.ClientId);
        builder.HasOne(connection => connection.Account).WithMany().HasForeignKey(connection => connection.AccountId);
        builder.Property(connection => connection.Id).HasColumnName("id").ValueGeneratedNever();
        builder.Property(connection => connection.TokenHash).HasColumnName("token_hash");
        builder.Property(connection => connection.AccountId).HasColumnName("account_id");
        builder.Property(connection => connection.ClientId).HasColumnName("client_id");
        builder.Property(connection => connection.CreatedAt).HasColumnName("created_at");
        builder.Property(connection => connection.ExpiresAt).HasColumnName("expires_at");
        builder.Property(connection => connection.LastUsedAt).HasColumnName("last_used_at");
    }
}
