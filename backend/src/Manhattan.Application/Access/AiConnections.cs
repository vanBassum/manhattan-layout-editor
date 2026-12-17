using System.Buffers.Text;
using System.Security.Cryptography;
using System.Text;
using Manhattan.Application.Projects;
using Manhattan.Domain;

namespace Manhattan.Application.Access;

/// <summary>
/// Letting in an AI assistant, the way OAuth does it: it introduces itself, somebody who is signed in allows it and gets
/// a code for it, and the assistant exchanges that for a token.
/// </summary>
public sealed class AiConnections(IAiConnectionRepository connections, Admission admission, TimeProvider clock)
{
    private const string TokenPrefix = "manhattan_";
    private static readonly TimeSpan UnusedClientLifetime = TimeSpan.FromDays(1);

    /// <summary>Anybody can introduce a client, so without a limit anybody could fill the database.</summary>
    private const int MaxUnusedClients = 200;

    public async Task<AiClient> RegisterAsync(string? name, string[] redirectUris, CancellationToken cancellationToken)
    {
        var now = clock.GetUtcNow();
        var client = AiClient.Create(name, redirectUris, now);
        await connections.RemoveUnusedClientsAsync(now - UnusedClientLifetime, MaxUnusedClients - 1, cancellationToken);
        connections.Add(client);
        await connections.SaveAsync(cancellationToken);
        return client;
    }

    public async Task<AiClient> GetClientAsync(string id, CancellationToken cancellationToken) =>
        await connections.FindClientAsync(id, cancellationToken)
            ?? throw new NotFoundException("This assistant is not known here. Let it connect again from the start.");

    /// <returns>The code to send the browser back with.</returns>
    public async Task<string> AllowAsync(
        Guid accountId, string clientId, string redirectUri, string challenge, CancellationToken cancellationToken)
    {
        var client = await GetClientAsync(clientId, cancellationToken);
        if (!client.RedirectUris.Contains(redirectUri))
        {
            throw new DomainException($"{client.Name} did not say that it would come from this address.");
        }

        if (challenge.Length != Base64Url.GetEncodedLength(SHA256.HashSizeInBytes))
        {
            throw new DomainException("The code challenge has to be a SHA-256 hash in base64url.");
        }

        var code = Secret.Create();
        connections.Add(AiPermission.Create(code, client, accountId, redirectUri, challenge, clock.GetUtcNow()));
        await connections.SaveAsync(cancellationToken);
        return code;
    }

    /// <returns>The token, which is not kept anywhere.</returns>
    public async Task<string> ConnectAsync(
        string code, string clientId, string redirectUri, string verifier, CancellationToken cancellationToken)
    {
        // A code is used up by any attempt, also by one that fails: then somebody else may have it.
        var permission = await connections.TakePermissionAsync(Secret.Hash(code), cancellationToken);
        var now = clock.GetUtcNow();
        if (permission is null
            || permission.ExpiresAt <= now
            || permission.ClientId != clientId
            || permission.RedirectUri != redirectUri
            || permission.Challenge != Base64Url.EncodeToString(SHA256.HashData(Encoding.UTF8.GetBytes(verifier))))
        {
            throw new DomainException("This code is not valid, or not any more.");
        }

        var token = TokenPrefix + Secret.Create();
        connections.Add(AiConnection.Create(token, permission, now));
        await connections.SaveAsync(cancellationToken);
        return token;
    }

    /// <summary>The account that a token works for, if it still gives access.</summary>
    public async Task<Account?> UseAsync(string token, CancellationToken cancellationToken)
    {
        var now = clock.GetUtcNow();
        if (await connections.FindAsync(Secret.Hash(token), cancellationToken) is not { } connection
            || connection.ExpiresAt <= now
            || !admission.MayEnter(connection.Account))
        {
            return null;
        }

        await connections.SetLastUsedAsync(connection.Id, now, cancellationToken);
        return connection.Account;
    }

    public Task<IReadOnlyList<AiConnection>> ListAsync(Guid accountId, CancellationToken cancellationToken) =>
        connections.ListAsync(accountId, clock.GetUtcNow(), cancellationToken);

    public async Task RevokeAsync(Guid accountId, Guid id, CancellationToken cancellationToken)
    {
        if (!await connections.RemoveAsync(accountId, id, cancellationToken))
        {
            throw new NotFoundException($"There is no connection {id}.");
        }
    }
}
