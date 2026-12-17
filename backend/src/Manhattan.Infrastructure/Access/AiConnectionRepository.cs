using Manhattan.Application.Access;
using Manhattan.Infrastructure.Persistence;
using Microsoft.EntityFrameworkCore;

namespace Manhattan.Infrastructure.Access;

internal sealed class AiConnectionRepository(ManhattanDbContext db) : IAiConnectionRepository
{
    public Task<AiClient?> FindClientAsync(string id, CancellationToken cancellationToken) =>
        db.AiClients.FirstOrDefaultAsync(client => client.Id == id, cancellationToken);

    public Task<AiConnection?> FindAsync(byte[] tokenHash, CancellationToken cancellationToken) =>
        db.AiConnections.AsNoTracking()
            .Include(connection => connection.Account)
            .FirstOrDefaultAsync(connection => connection.TokenHash == tokenHash, cancellationToken);

    public async Task<IReadOnlyList<AiConnection>> ListAsync(
        Guid accountId, DateTimeOffset now, CancellationToken cancellationToken) =>
        await db.AiConnections.AsNoTracking()
            .Include(connection => connection.Client)
            .Where(connection => connection.AccountId == accountId && connection.ExpiresAt > now)
            .OrderByDescending(connection => connection.CreatedAt)
            .ToListAsync(cancellationToken);

    public void Add(AiClient client) => db.AiClients.Add(client);

    public void Add(AiPermission permission) => db.AiPermissions.Add(permission);

    public void Add(AiConnection connection) => db.AiConnections.Add(connection);

    public Task SaveAsync(CancellationToken cancellationToken) => db.SaveChangesAsync(cancellationToken);

    public async Task<AiPermission?> TakePermissionAsync(byte[] codeHash, CancellationToken cancellationToken)
    {
        var permissions = db.AiPermissions.Where(permission => permission.CodeHash == codeHash);
        var permission = await permissions.AsNoTracking().FirstOrDefaultAsync(cancellationToken);
        return await permissions.ExecuteDeleteAsync(cancellationToken) == 1 ? permission : null;
    }

    public Task SetLastUsedAsync(Guid id, DateTimeOffset now, CancellationToken cancellationToken) =>
        db.AiConnections.Where(connection => connection.Id == id)
            .ExecuteUpdateAsync(set => set.SetProperty(connection => connection.LastUsedAt, now), cancellationToken);

    public async Task<bool> RemoveAsync(Guid accountId, Guid id, CancellationToken cancellationToken) =>
        await db.AiConnections
            .Where(connection => connection.AccountId == accountId && connection.Id == id)
            .ExecuteDeleteAsync(cancellationToken) == 1;

    // A permission that was never collected goes with its client.
    public async Task RemoveUnusedClientsAsync(DateTimeOffset before, int keep, CancellationToken cancellationToken)
    {
        var unused = db.AiClients.Where(client => !db.AiConnections.Any(connection => connection.ClientId == client.Id));
        await unused.Where(client => client.CreatedAt < before).ExecuteDeleteAsync(cancellationToken);
        await unused.OrderByDescending(client => client.CreatedAt).Skip(keep).ExecuteDeleteAsync(cancellationToken);
    }
}
