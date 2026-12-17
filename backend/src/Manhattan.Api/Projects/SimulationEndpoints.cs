using Manhattan.Application.Drafts;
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
        simulation.MapPost("/measurements/operating-point/sweep/setup", GetSweepSetupAsync).WithName("GetSweepSetup")
            .WithSummary("How the sweep is set, what else it can be set to, and what it would measure.");
        simulation.MapPost("/measurements/operating-point/sweep", MeasureSweepAsync).WithName("MeasureSweep")
            .WithSummary("Measures the sweep of the design. Says how far it is, and gives the result with the last event. Leaving stops it.");
    }

    private static async Task<Ok<DrawnOperatingPoint>> MeasureOperatingPointAsync(
        Guid id, OperatingPointRequest request, OperatingPoint operatingPoint, CancellationToken cancellationToken) =>
        TypedResults.Ok(await operatingPoint.MeasureAndDrawAsync(id, request.Version, request.Changes, request.At, cancellationToken));

    private static async Task<Ok<SweepSetup>> GetSweepSetupAsync(
        Guid id, DraftRequest request, SweepRunner sweep, CancellationToken cancellationToken) =>
        TypedResults.Ok(await sweep.GetSetupAsync(id, request.Version, request.Changes, cancellationToken));

    private static async Task<ServerSentEventsResult<SweepProgress>> MeasureSweepAsync(
        Guid id, DraftRequest request, SweepRunner sweep, CancellationToken cancellationToken)
    {
        // What cannot be measured is refused here, before the stream starts.
        var prepared = await sweep.PrepareAsync(id, request.Version, request.Changes, cancellationToken);
        return TypedResults.ServerSentEvents(sweep.MeasureAsync(prepared, cancellationToken));
    }
}

/// <param name="At">A point of a sweep that was measured, to look at in place of what is on the bench.</param>
internal sealed record OperatingPointRequest(int? Version, IReadOnlyList<DraftChange> Changes, SweepPoint? At = null);
