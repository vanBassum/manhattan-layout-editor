namespace Manhattan.Application.Access;

/// <summary>An AI assistant that may work on the designs for its account.</summary>
public sealed class AiConnection
{
    /// <summary>After this the assistant has to ask again.</summary>
    public static readonly TimeSpan Lifetime = TimeSpan.FromDays(90);

    private AiConnection()
    {
    }

    public Guid Id { get; private init; }

    public byte[] TokenHash { get; private init; } = [];

    public Guid AccountId { get; private init; }

    public Account Account { get; private init; } = null!;

    public string ClientId { get; private init; } = "";

    public AiClient Client { get; private init; } = null!;

    public DateTimeOffset CreatedAt { get; private init; }

    public DateTimeOffset ExpiresAt { get; private init; }

    public DateTimeOffset? LastUsedAt { get; private init; }

    internal static AiConnection Create(string token, AiPermission permission, DateTimeOffset now) => new()
    {
        Id = Guid.CreateVersion7(now),
        TokenHash = Secret.Hash(token),
        AccountId = permission.AccountId,
        ClientId = permission.ClientId,
        CreatedAt = now,
        ExpiresAt = now + Lifetime,
    };
}
