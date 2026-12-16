namespace Manhattan.Application.Access;

/// <summary>
/// The browsers that are signed in. A browser only holds a key; everything else is here, so ending a session works at
/// once.
/// </summary>
public sealed class Sessions(ISessionRepository sessions, Admission admission, TimeProvider clock)
{
    /// <returns>The key, which is not kept anywhere.</returns>
    public async Task<string> StartAsync(Guid accountId, string? idToken, CancellationToken cancellationToken)
    {
        var now = clock.GetUtcNow();
        await sessions.RemoveExpiredAsync(now, cancellationToken);
        var key = Secret.Create();
        sessions.Add(Session.Start(key, accountId, idToken, now));
        await sessions.SaveAsync(cancellationToken);
        return key;
    }

    /// <summary>The session, if it still gives access.</summary>
    public async Task<Session?> FindAsync(string key, CancellationToken cancellationToken) =>
        await sessions.FindAsync(Secret.Hash(key), cancellationToken) is { } session
        && session.ExpiresAt > clock.GetUtcNow()
        && admission.MayEnter(session.Account)
            ? session
            : null;

    public async Task RenewAsync(string key, CancellationToken cancellationToken)
    {
        if (await FindAsync(key, cancellationToken) is { } session)
        {
            session.Renew(clock.GetUtcNow());
            await sessions.SaveAsync(cancellationToken);
        }
    }

    public Task EndAsync(string key, CancellationToken cancellationToken) =>
        sessions.RemoveAsync(Secret.Hash(key), cancellationToken);
}
