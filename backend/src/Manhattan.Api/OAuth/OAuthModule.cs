namespace Manhattan.Api.OAuth;

/// <summary>Where WP-OA (OAuth for MCP clients) plugs into Program.cs. Empty until that work package fills it.</summary>
public static class OAuthModule
{
    public static IServiceCollection AddManhattanOAuth(this IServiceCollection services) => services;

    public static IEndpointRouteBuilder MapOAuth(this IEndpointRouteBuilder endpoints) => endpoints;
}
