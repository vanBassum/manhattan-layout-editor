using Manhattan.Application.Access;
using Manhattan.Infrastructure.Persistence;
using Microsoft.EntityFrameworkCore;

namespace Manhattan.Infrastructure.Access;

internal sealed class SessionRepository(ManhattanDbContext db) : ISessionRepository
{
    public Task<Session?> FindAsync(byte[] keyHash, CancellationToken cancellationToken) =>
        db.Sessions.Include(session => session.Account)
            .FirstOrDefaultAsync(session => session.KeyHash == keyHash, cancellationToken);

    public void Add(Session session) => db.Sessions.Add(session);

    public Task SaveAsync(CancellationToken cancellationToken) => db.SaveChangesAsync(cancellationToken);

    public Task RemoveAsync(byte[] keyHash, CancellationToken cancellationToken) =>
        db.Sessions.Where(session => session.KeyHash == keyHash).ExecuteDeleteAsync(cancellationToken);

    public Task RemoveExpiredAsync(DateTimeOffset now, CancellationToken cancellationToken) =>
        db.Sessions.Where(session => session.ExpiresAt <= now).ExecuteDeleteAsync(cancellationToken);
}
