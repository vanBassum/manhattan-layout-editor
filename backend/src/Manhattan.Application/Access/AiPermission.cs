namespace Manhattan.Application.Access;

/// <summary>
/// Somebody allowed an assistant in, and it has yet to collect its token with the code it got. That works once.
/// </summary>
public sealed class AiPermission
{
    public static readonly TimeSpan Lifetime = TimeSpan.FromMinutes(5);

    private AiPermission()
    {
    }

    public byte[] CodeHash { get; private init; } = [];

    public string ClientId { get; private init; } = "";

    public Guid AccountId { get; private init; }

    public string RedirectUri { get; private init; } = "";

    /// <summary>The hash of a secret that only the assistant knows that asked for permission (PKCE).</summary>
    public string Challenge { get; private init; } = "";

    public DateTimeOffset ExpiresAt { get; private init; }

    internal static AiPermission Create(
        string code, AiClient client, Guid accountId, string redirectUri, string challenge, DateTimeOffset now) => new()
        {
            CodeHash = Secret.Hash(code),
            ClientId = client.Id,
            AccountId = accountId,
            RedirectUri = redirectUri,
            Challenge = challenge,
            ExpiresAt = now + Lifetime,
        };
}
