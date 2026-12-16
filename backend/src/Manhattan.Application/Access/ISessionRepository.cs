namespace Manhattan.Application.Access;

public interface ISessionRepository
{
    /// <summary>The session with its account. Changes to it are saved by <see cref="SaveAsync"/>.</summary>
    Task<Session?> FindAsync(byte[] keyHash, CancellationToken cancellationToken);

    void Add(Session session);

    Task SaveAsync(CancellationToken cancellationToken);

    Task RemoveAsync(byte[] keyHash, CancellationToken cancellationToken);

    Task RemoveExpiredAsync(DateTimeOffset now, CancellationToken cancellationToken);
}
