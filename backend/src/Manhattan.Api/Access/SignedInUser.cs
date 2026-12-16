using System.Security.Claims;
using Manhattan.Application.Access;

namespace Manhattan.Api.Access;

/// <summary>An account as the user of a request.</summary>
internal static class SignedInUser
{
    private const string Id = "sub";
    private const string Email = "email";
    private const string Name = "name";

    public static ClaimsPrincipal From(Account account, string scheme, params IEnumerable<Claim> more) =>
        new(new ClaimsIdentity(
            [new(Id, account.Id.ToString()), new(Email, account.Email), new(Name, account.Name), .. more], scheme, Name, null));

    extension(ClaimsPrincipal user)
    {
        public Guid AccountId => Guid.Parse(user.FindFirstValue(Id)!);

        public string AccountEmail => user.FindFirstValue(Email)!;

        public string AccountName => user.FindFirstValue(Name)!;
    }
}
