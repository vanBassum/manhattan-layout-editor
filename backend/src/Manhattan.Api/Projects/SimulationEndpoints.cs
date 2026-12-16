using Manhattan.Application.Edits;
using Manhattan.Application.Simulation;
using Microsoft.AspNetCore.Http.HttpResults;

namespace Manhattan.Api.Projects;

/// <summary>An endpoint for every instrument.</summary>
internal static class SimulationEndpoints
{
    public static void MapSimulation(this IEndpointRouteBuilder endpoints)
    {
        var simulation = endpoints.MapGroup("/api/projects/{id:guid}").WithTags("Simulation")
            .ProducesProblem(StatusCodes.Status400BadRequest)
            .ProducesProblem(StatusCodes.Status404NotFound);
        simulation.MapPost("/measurements/operating-point", MeasureOperatingPointAsync).WithName("MeasureOperatingPoint")
            .WithSummary("Measures without changing anything.");
    }

    private static async Task<Ok<DrawnOperatingPoint>> MeasureOperatingPointAsync(
        Guid id, MeasureRequest request, OperatingPoint operatingPoint, CancellationToken cancellationToken) =>
        TypedResults.Ok(await operatingPoint.MeasureAndDrawAsync(id, request.Version, request.Temporary, cancellationToken));
}

/// <param name="Version">Null for the current one.</param>
/// <param name="Temporary">What is different for this measurement only.</param>
internal sealed record MeasureRequest(int? Version, IReadOnlyList<CircuitEdit> Temporary);
