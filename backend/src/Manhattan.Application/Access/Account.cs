namespace Manhattan.Application.Access;

/// <summary>
/// Somebody who signed in and was let in. Tied to one identity at the provider: whoever gets the same e-mail address
/// there later is still somebody else.
/// </summary>
public sealed class Account
{
    public const int MaxIssuerLength = 500;
    public const int MaxSubjectLength = 255;
    public const int MaxEmailLength = 320;
    public const int MaxNameLength = 200;

    private Account()
    {
    }

    public Guid Id { get; private init; }

    public string Issuer { get; private init; } = "";

    public string Subject { get; private init; } = "";

    /// <summary>In lower case.</summary>
    public string Email { get; private init; } = "";

    public string Name { get; private init; } = "";

    public DateTimeOffset CreatedAt { get; private init; }

    internal static Account Create(ExternalIdentity identity, string email, DateTimeOffset now)
    {
        var name = string.IsNullOrWhiteSpace(identity.Name) ? email : identity.Name.Trim();
        return new()
        {
            Id = Guid.CreateVersion7(now),
            Issuer = identity.Issuer,
            Subject = identity.Subject,
            Email = email,
            Name = name[..Math.Min(name.Length, MaxNameLength)],
            CreatedAt = now,
        };
    }

    internal static string NormalizeEmail(string email) => email.Trim().ToLowerInvariant();
}
