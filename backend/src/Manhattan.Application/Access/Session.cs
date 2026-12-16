namespace Manhattan.Application.Access;

/// <summary>One browser that is signed in.</summary>
public sealed class Session
{
    /// <summary>It ends after this long without a request.</summary>
    public static readonly TimeSpan IdleTime = TimeSpan.FromHours(8);

    /// <summary>It ends this long after signing in, however much it is used.</summary>
    public static readonly TimeSpan Lifetime = TimeSpan.FromDays(7);

    private Session()
    {
    }

    public byte[] KeyHash { get; private init; } = [];

    public Account Account { get; private init; } = null!;

    public Guid AccountId { get; private init; }

    public DateTimeOffset CreatedAt { get; private init; }

    public DateTimeOffset RenewedAt { get; private set; }

    /// <summary>The provider's token of this sign-in, to be able to sign out there too.</summary>
    public string? IdToken { get; private init; }

    public DateTimeOffset ExpiresAt { get; private set; }

    internal static Session Start(string key, Guid accountId, string? idToken, DateTimeOffset now)
    {
        var session = new Session
        {
            KeyHash = Secret.Hash(key),
            AccountId = accountId,
            CreatedAt = now,
            IdToken = idToken,
        };
        session.Renew(now);
        return session;
    }

    internal void Renew(DateTimeOffset now)
    {
        var end = CreatedAt + Lifetime;
        RenewedAt = now;
        ExpiresAt = now + IdleTime < end ? now + IdleTime : end;
    }
}
