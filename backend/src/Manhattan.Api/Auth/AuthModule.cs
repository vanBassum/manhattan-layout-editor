namespace Manhattan.Api.Auth;

/// <summary>Where WP-AU (owner login, sessions, CSRF) plugs into Program.cs. Empty until that work package fills it.</summary>
public static class AuthModule
{
    /// <summary>Authentication schemes and policies; Program.cs already adds the authentication and authorization services.</summary>
    public static IServiceCollection AddManhattanAuth(this IServiceCollection services) => services;

    /// <summary>The CSRF check on mutating requests (main plan §9: a fixed header, Origin and Sec-Fetch-Site).</summary>
    public static IApplicationBuilder UseManhattanCsrf(this IApplicationBuilder app) => app;

    public static IEndpointRouteBuilder MapAuth(this IEndpointRouteBuilder endpoints) => endpoints;
}
