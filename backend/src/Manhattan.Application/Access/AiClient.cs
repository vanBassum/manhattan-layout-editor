using Manhattan.Domain;

namespace Manhattan.Application.Access;

/// <summary>An AI assistant that introduced itself. Anybody can do that, so it means nothing until it is allowed.</summary>
public sealed class AiClient
{
    public const int MaxNameLength = 100;
    public const int MaxRedirectUris = 5;
    public const int MaxRedirectUriLength = 2000;

    private AiClient()
    {
    }

    public string Id { get; private init; } = "";

    /// <summary>What it calls itself.</summary>
    public string Name { get; private init; } = "";

    /// <summary>Where it can have the browser sent back to; nowhere else.</summary>
    public string[] RedirectUris { get; private init; } = [];

    public DateTimeOffset CreatedAt { get; private init; }

    internal static AiClient Create(string? name, string[] redirectUris, DateTimeOffset now)
    {
        if (redirectUris.Length is 0 or > MaxRedirectUris || !redirectUris.All(IsAllowed))
        {
            throw new DomainException(
                $"Give 1 to {MaxRedirectUris} redirect URIs, each https, or http on this computer, of at most {MaxRedirectUriLength} characters.");
        }

        name = string.IsNullOrWhiteSpace(name) ? "AI assistant" : name.Trim();
        return new()
        {
            Id = Secret.Create(),
            Name = name[..Math.Min(name.Length, MaxNameLength)],
            RedirectUris = redirectUris,
            CreatedAt = now,
        };
    }

    private static bool IsAllowed(string? uri) =>
        uri is { Length: <= MaxRedirectUriLength }
        && Uri.TryCreate(uri, UriKind.Absolute, out var parsed)
        && parsed.Fragment.Length == 0
        && (parsed.Scheme == Uri.UriSchemeHttps || (parsed.Scheme == Uri.UriSchemeHttp && parsed.IsLoopback));
}
