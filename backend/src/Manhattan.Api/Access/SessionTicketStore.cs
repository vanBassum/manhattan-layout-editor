using System.Security.Claims;
using Manhattan.Application.Access;
using Microsoft.AspNetCore.Authentication;
using Microsoft.AspNetCore.Authentication.Cookies;

namespace Manhattan.Api.Access;

/// <summary>Keeps what the cookie stands for in the sessions of the application; the cookie only has the key.</summary>
internal sealed class SessionTicketStore(IServiceScopeFactory scopes) : ITicketStore
{
    /// <summary>The item of a sign-in that carries the provider's token.</summary>
    public const string IdToken = "id_token";

    private const string Key = "session";

    public Task<string> StoreAsync(AuthenticationTicket ticket) =>
        UseAsync(sessions => sessions.StartAsync(ticket.Principal.AccountId, ticket.Properties.GetString(IdToken), default));

    public async Task<AuthenticationTicket?> RetrieveAsync(string key)
    {
        if (await UseAsync(sessions => sessions.FindAsync(key, default)) is not { } session)
        {
            return null;
        }

        var properties = new AuthenticationProperties
        {
            IssuedUtc = session.RenewedAt,
            ExpiresUtc = session.ExpiresAt,
            IsPersistent = true,
        };
        properties.SetString(IdToken, session.IdToken);
        return new(
            SignedInUser.From(session.Account, SignInSetup.SessionScheme, new Claim(Key, key)), properties, SignInSetup.SessionScheme);
    }

    public Task RenewAsync(string key, AuthenticationTicket ticket) =>
        UseAsync(async sessions =>
        {
            await sessions.RenewAsync(key, default);
            return true;
        });

    public Task RemoveAsync(string key) =>
        UseAsync(async sessions =>
        {
            await sessions.EndAsync(key, default);
            return true;
        });

    /// <summary>Whether the session that a request came in with still gives access, for a request that stays open.</summary>
    public async Task<bool> IsOpenAsync(ClaimsPrincipal user) =>
        user.FindFirstValue(Key) is { } key && await RetrieveAsync(key) is not null;

    /// <summary>In a scope of its own: the cookie is also read and renewed while a request is busy with the database.</summary>
    private async Task<T> UseAsync<T>(Func<Sessions, Task<T>> use)
    {
        await using var scope = scopes.CreateAsyncScope();
        return await use(scope.ServiceProvider.GetRequiredService<Sessions>());
    }
}
