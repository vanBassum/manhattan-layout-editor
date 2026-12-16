namespace Manhattan.Api.Access;

internal static class ReturnUrl
{
    /// <summary>
    /// Where to go after signing in. Only a page of our own: a link to the login can never end up at another site.
    /// </summary>
    public static string Local(string? url) =>
        url is ['/', ..] and not ['/', '/', ..]
        && !url.Any(character => character == '\\' || char.IsControl(character))
        && !new PathString(url.Split('?', '#')[0]).StartsWithSegments("/api", StringComparison.OrdinalIgnoreCase)
            ? url
            : "/";
}
