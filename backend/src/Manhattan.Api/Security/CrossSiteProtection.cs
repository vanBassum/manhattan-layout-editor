using Manhattan.Api.Access;
using Microsoft.Extensions.Options;

namespace Manhattan.Api.Security;

/// <summary>
/// Refuses a change that another site makes a browser send along with our cookie. Our viewer adds a header that another
/// site cannot add. The browser says where a request comes from, and that has to be us as well.
/// </summary>
/// <remarks>So a GET never changes anything.</remarks>
internal sealed class CrossSiteProtection(RequestDelegate next, IOptions<SignInSettings> settings)
{
    public const string Header = "X-Manhattan-Csrf";

    public Task InvokeAsync(HttpContext context)
    {
        var request = context.Request;
        if (HttpMethods.IsGet(request.Method)
            || HttpMethods.IsHead(request.Method)
            || HttpMethods.IsOptions(request.Method)
            || context.GetEndpoint()?.Metadata.GetMetadata<IgnoresCookies>() is not null
            || IsOurs(request))
        {
            return next(context);
        }

        context.Response.StatusCode = StatusCodes.Status403Forbidden;
        return Task.CompletedTask;
    }

    private bool IsOurs(HttpRequest request) =>
        request.Headers[Header] == "1"
        && (request.Headers.Origin is [] || request.Headers.Origin == settings.Value.PublicOrigin)
        && (request.Headers["Sec-Fetch-Site"] is [] || request.Headers["Sec-Fetch-Site"] == "same-origin");
}

/// <summary>On an endpoint that does not look at the session, so that another site has nothing to misuse.</summary>
internal sealed class IgnoresCookies;
