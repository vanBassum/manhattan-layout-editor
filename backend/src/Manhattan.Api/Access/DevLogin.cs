using Manhattan.Application.Access;
using Microsoft.AspNetCore.Authentication;
using Microsoft.Extensions.Options;

namespace Manhattan.Api.Access;

/// <summary>
/// Signs in without a provider, for development. From there on everything is as it is in production.
/// </summary>
internal static class DevLogin
{
    private const string Issuer = "urn:manhattan:dev-login";

    public static async Task<IResult> SignInAsync(HttpContext context, string page)
    {
        var services = context.RequestServices;
        var email = services.GetRequiredService<IOptions<AccessSettings>>().Value.AllowedEmail;
        var result = await services.GetRequiredService<Admission>()
            .AdmitAsync(new(Issuer, email, email, EmailVerified: true, "Developer"), context.RequestAborted);
        if (result.Account is not { } account)
        {
            return Results.Redirect(SignInProblem.Page(SignInProblem.Of(result.Refusal!.Value)));
        }

        await context.SignInAsync(SignedInUser.From(account, SignInSetup.SessionScheme), new() { IsPersistent = true });
        return Results.Redirect(page);
    }
}
