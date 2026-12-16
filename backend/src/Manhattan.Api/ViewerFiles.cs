namespace Manhattan.Api;

/// <summary>The built viewer, in wwwroot of the image. It is open to anybody: the login is a page of it.</summary>
internal static class ViewerFiles
{
    private static readonly StaticFileOptions Options = new()
    {
        OnPrepareResponse = file => file.Context.Response.Headers.CacheControl =
            // The name of a built file changes with what is in it.
            file.Context.Request.Path.StartsWithSegments("/assets", StringComparison.Ordinal) ? "public, max-age=31536000, immutable" : "no-cache",
    };

    public static void UseViewerFiles(this IApplicationBuilder app) => app.UseStaticFiles(Options);

    /// <summary>All routes of the viewer load index.html, but an address that a program asks for is an error.</summary>
    public static void MapViewerPages(this IEndpointRouteBuilder endpoints)
    {
        endpoints.MapFallback("/api/{**path}", () => Results.NotFound()).ExcludeFromDescription();
        endpoints.MapFallback("/.well-known/{**path}", () => Results.NotFound()).AllowAnonymous().ExcludeFromDescription();
        endpoints.MapFallbackToFile("index.html", Options).AllowAnonymous();
    }
}
