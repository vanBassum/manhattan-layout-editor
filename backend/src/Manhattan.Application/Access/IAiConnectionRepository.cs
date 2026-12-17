namespace Manhattan.Application.Access;

public interface IAiConnectionRepository
{
    Task<AiClient?> FindClientAsync(string id, CancellationToken cancellationToken);

    /// <summary>The connection with its account.</summary>
    Task<AiConnection?> FindAsync(byte[] tokenHash, CancellationToken cancellationToken);

    /// <summary>The connections that still work, with their clients; the newest first.</summary>
    Task<IReadOnlyList<AiConnection>> ListAsync(Guid accountId, DateTimeOffset now, CancellationToken cancellationToken);

    void Add(AiClient client);

    void Add(AiPermission permission);

    void Add(AiConnection connection);

    Task SaveAsync(CancellationToken cancellationToken);

    /// <summary>Gives the permission and removes it. Of two at the same moment only one gets it.</summary>
    Task<AiPermission?> TakePermissionAsync(byte[] codeHash, CancellationToken cancellationToken);

    Task SetLastUsedAsync(Guid id, DateTimeOffset now, CancellationToken cancellationToken);

    /// <returns>False when the account has no such connection.</returns>
    Task<bool> RemoveAsync(Guid accountId, Guid id, CancellationToken cancellationToken);

    /// <summary>Removes the clients from before that never got a connection, and of the others all but the newest.</summary>
    /// <param name="keep">How many of those without a connection may stay.</param>
    Task RemoveUnusedClientsAsync(DateTimeOffset before, int keep, CancellationToken cancellationToken);
}
