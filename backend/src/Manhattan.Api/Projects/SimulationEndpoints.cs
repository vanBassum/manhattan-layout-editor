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
        simulation.MapPost("/measurements/ac/setup", GetAcSetupAsync).WithName("GetAcSetup")
            .WithSummary("Everything to set the measurement of small signals with, and what would be measured.");
        simulation.MapPost("/measurements/ac", MeasureAcAsync).WithName("MeasureAc")
            .WithSummary("Measures how the design answers small signals. Says how far it is, and gives the result with the last event. Leaving stops it.");
        simulation.MapPost("/measurements/ac/point", MeasureAcPointAsync).WithName("MeasureAcPoint")
            .WithSummary("Everything in the circuit at one frequency of a result, and the schematic with that in it.");
        simulation.MapPost("/measurements/transient/setup", GetTransientSetupAsync).WithName("GetTransientSetup")
            .WithSummary("Everything to set the measurement over the time with, and what would be measured.");
        simulation.MapPost("/measurements/transient", MeasureTransientAsync).WithName("MeasureTransient")
            .WithSummary("Measures what the design does over the time. Says how far it is, and gives the result with the last event. Leaving stops it.");
        simulation.MapPost("/measurements/transient/point", FilmTransientAsync).WithName("MeasureTransientPoint")
            .WithSummary("Everything in the circuit at one moment of a result and at others around it, and the schematic to see that in.");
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

    private static async Task<Ok<AcSetupView>> GetAcSetupAsync(
        Guid id, DraftRequest request, AcAnalysis ac, CancellationToken cancellationToken) =>
        TypedResults.Ok(await ac.GetSetupAsync(id, request.Version, request.Changes, cancellationToken));

    private static async Task<ServerSentEventsResult<AcProgress>> MeasureAcAsync(
        Guid id, AcRequest request, AcAnalysis ac, CancellationToken cancellationToken)
    {
        // What cannot be measured is refused here, before the stream starts.
        var prepared = await ac.PrepareAsync(id, request.Version, request.Changes, cancellationToken);
        return TypedResults.ServerSentEvents(ac.MeasureAsync(prepared, request.Cutoff, cancellationToken));
    }

    private static async Task<Ok<DrawnAcPoint>> MeasureAcPointAsync(
        Guid id, AcPointRequest request, AcAnalysis ac, CancellationToken cancellationToken) =>
        TypedResults.Ok(await ac.MeasureAndDrawAsync(id, request.Version, request.Changes, request.At, cancellationToken));

    private static async Task<Ok<TransientSetupView>> GetTransientSetupAsync(
        Guid id, DraftRequest request, TransientAnalysis transient, CancellationToken cancellationToken) =>
        TypedResults.Ok(await transient.GetSetupAsync(id, request.Version, request.Changes, cancellationToken));

    private static async Task<ServerSentEventsResult<TransientProgress>> MeasureTransientAsync(
        Guid id, TransientRunRequest request, TransientAnalysis transient, CancellationToken cancellationToken)
    {
        // What cannot be measured is refused here, before the stream starts.
        var prepared = await transient.PrepareAsync(id, request.Version, request.Changes, request.Window, request.HasSpectrum, cancellationToken);
        return TypedResults.ServerSentEvents(transient.MeasureAsync(prepared, cancellationToken));
    }

    private static async Task<Ok<TransientFilm>> FilmTransientAsync(
        Guid id, TransientPointRequest request, TransientAnalysis transient, CancellationToken cancellationToken) =>
        TypedResults.Ok(await transient.FilmAsync(id, request.Version, request.Changes, request.At, cancellationToken));
}

/// <param name="At">A moment of a result.</param>
internal sealed record TransientPointRequest(int? Version, IReadOnlyList<DraftChange> Changes, TransientPoint At);

/// <param name="Window">A part of a result to see every step of. Null for all of it.</param>
/// <param name="HasSpectrum">Whether to find the frequencies in every curve as well.</param>
internal sealed record TransientRunRequest(int? Version, IReadOnlyList<DraftChange> Changes, TransientWindow? Window = null, bool HasSpectrum = false);

/// <param name="At">A point of a result.</param>
internal sealed record AcPointRequest(int? Version, IReadOnlyList<DraftChange> Changes, AcPoint At);

/// <param name="Cutoff">What to look for −3 dB points with. Null to look for none.</param>
internal sealed record AcRequest(int? Version, IReadOnlyList<DraftChange> Changes, CutoffReference? Cutoff = null);

/// <param name="At">A point of a sweep that was measured, to look at in place of what is on the bench.</param>
internal sealed record OperatingPointRequest(int? Version, IReadOnlyList<DraftChange> Changes, SweepPoint? At = null);
