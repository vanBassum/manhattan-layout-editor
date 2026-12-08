namespace Manhattan.Api.Interaction;

/// <summary>Where WP-L and then WP-H (the editor hub) plugs into Program.cs. Empty until that work package fills it.</summary>
public static class InteractionModule
{
    public static IServiceCollection AddManhattanInteraction(this IServiceCollection services) => services;

    public static IEndpointRouteBuilder MapInteraction(this IEndpointRouteBuilder endpoints) => endpoints;
}
