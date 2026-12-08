namespace Manhattan.Api.Mcp;

/// <summary>Where WP-MC (the MCP server) plugs into Program.cs. Empty until that work package fills it.</summary>
public static class McpModule
{
    public static IServiceCollection AddManhattanMcp(this IServiceCollection services) => services;

    public static IEndpointRouteBuilder MapMcp(this IEndpointRouteBuilder endpoints) => endpoints;
}
