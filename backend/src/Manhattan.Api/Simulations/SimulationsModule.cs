namespace Manhattan.Api.Simulations;

/// <summary>Where WP-S2 (simulation runs) plugs into Program.cs. Empty until that work package fills it.</summary>
public static class SimulationsModule
{
    public static IServiceCollection AddManhattanSimulations(this IServiceCollection services) => services;

    public static IEndpointRouteBuilder MapSimulations(this IEndpointRouteBuilder endpoints) => endpoints;
}
