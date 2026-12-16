using Microsoft.Extensions.Options;

namespace Manhattan.Application.Access;

/// <summary>
/// Decides who may come in. The provider only says who somebody is; also somebody it lets through can be refused here.
/// </summary>
public sealed class Admission(IAccountRepository accounts, IOptions<AccessSettings> settings, TimeProvider clock)
{
    public async Task<AdmissionResult> AdmitAsync(ExternalIdentity identity, CancellationToken cancellationToken)
    {
        if (await accounts.FindAsync(identity.Issuer, identity.Subject, cancellationToken) is { } known)
        {
            return MayEnter(known) ? new(known, null) : Refuse(Refusal.NotAllowed);
        }

        // Without this anybody could claim the address at the provider.
        if (string.IsNullOrWhiteSpace(identity.Email) || !identity.EmailVerified)
        {
            return Refuse(Refusal.EmailUnverified);
        }

        var email = Account.NormalizeEmail(identity.Email);
        if (!IsAllowed(email))
        {
            return Refuse(Refusal.NotAllowed);
        }

        if (await accounts.EmailExistsAsync(email, cancellationToken))
        {
            return Refuse(Refusal.EmailInUse);
        }

        var account = Account.Create(identity, email, clock.GetUtcNow());
        await accounts.AddAsync(account, cancellationToken);
        return new(account, null);
    }

    /// <summary>Asked again on every request, so taking somebody's access away works at once.</summary>
    public bool MayEnter(Account account) => IsAllowed(account.Email);

    private bool IsAllowed(string email) => email == Account.NormalizeEmail(settings.Value.AllowedEmail);

    private static AdmissionResult Refuse(Refusal refusal) => new(null, refusal);
}

/// <summary>An account, or why not.</summary>
public sealed record AdmissionResult(Account? Account, Refusal? Refusal);

public enum Refusal
{
    EmailUnverified,
    NotAllowed,

    /// <summary>The address has an account, of another identity at the provider.</summary>
    EmailInUse,
}
