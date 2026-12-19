using System.Globalization;
using Manhattan.Application.Designs;
using Manhattan.Application.Drafts;
using Manhattan.Application.Drawings;
using Manhattan.Application.Edits;
using Manhattan.Application.Projects;
using Manhattan.Application.Simulation;
using Manhattan.Domain;
using Microsoft.AspNetCore.Http.HttpResults;

namespace Manhattan.Api.Projects;

/// <summary>Reading any version of a design, and changing the current one.</summary>
internal static class DesignEndpoints
{
    public static void MapDesigns(this IEndpointRouteBuilder endpoints)
    {
        var design = endpoints.MapGroup("/api/projects/{id:guid}").WithTags("Designs")
            .ProducesProblem(StatusCodes.Status400BadRequest)
            .ProducesProblem(StatusCodes.Status404NotFound);
        design.MapGet("/schematic", GetSchematicAsync).WithName("GetSchematic");
        design.MapGet("/board", GetBoardAsync).WithName("GetBoard");
        design.MapGet("/schematic.png", GetSchematicImageAsync).WithName("GetSchematicImage")
            .Produces(StatusCodes.Status200OK, contentType: "image/png");
        design.MapGet("/board.png", GetBoardImageAsync).WithName("GetBoardImage")
            .Produces(StatusCodes.Status200OK, contentType: "image/png");
        design.MapGet("/versions", ListVersionsAsync).WithName("ListVersions");

        // These change nothing. They are posts because a draft is too long for an address.
        design.MapPost("/draft", ReviewDraftAsync).WithName("ReviewDraft").WithSummary("Says of each change whether it can be saved.");
        design.MapPost("/draft/schematic", DrawSchematicAsync).WithName("DrawSchematic");
        design.MapPost("/draft/board", DrawBoardAsync).WithName("DrawBoard");
        design.MapPost("/draft/bench", GetBenchAsync).WithName("GetBench").WithSummary("What the design is measured with, without measuring it.");

        var changes = design.MapGroup("").ProducesProblem(StatusCodes.Status409Conflict);
        changes.MapPost("/edits", EditAsync).WithName("EditDesign").WithSummary("Makes all edits as one version, or none of them.");
        changes.MapPost("/undo", UndoAsync).WithName("UndoChange");
        changes.MapPost("/redo", RedoAsync).WithName("RedoChange");
        changes.MapPost("/versions/{number:int}/restore", RestoreAsync).WithName("RestoreVersion");
    }

    private static async Task<Ok<SchematicView>> GetSchematicAsync(
        Guid id, DesignReader designs, CancellationToken cancellationToken, int? version = null) =>
        TypedResults.Ok(await designs.GetSchematicAsync(id, version, cancellationToken));

    private static async Task<Ok<BoardView>> GetBoardAsync(
        Guid id, DesignReader designs, CancellationToken cancellationToken, int? version = null) =>
        TypedResults.Ok(await designs.GetBoardAsync(id, version, cancellationToken));

    private static async Task<Ok<IReadOnlyList<ReviewedChange>>> ReviewDraftAsync(
        Guid id, DraftRequest request, DraftReader drafts, CancellationToken cancellationToken) =>
        TypedResults.Ok(await drafts.ReviewAsync(id, request.Version, request.Changes, cancellationToken));

    private static async Task<Ok<DrawnSchematic>> DrawSchematicAsync(
        Guid id, DraftRequest request, DraftReader drafts, CancellationToken cancellationToken) =>
        TypedResults.Ok(await drafts.GetSchematicAsync(id, request.Version, request.Changes, cancellationToken));

    private static async Task<Ok<BenchView>> GetBenchAsync(
        Guid id, DraftRequest request, DraftReader drafts, CancellationToken cancellationToken) =>
        TypedResults.Ok(await drafts.GetBenchAsync(id, request.Version, request.Changes, cancellationToken));

    private static async Task<Ok<DrawnBoard>> DrawBoardAsync(
        Guid id, DraftRequest request, DraftReader drafts, CancellationToken cancellationToken) =>
        TypedResults.Ok(await drafts.GetBoardAsync(id, request.Version, request.Changes, cancellationToken));

    /// <param name="region">What to show: x,y,width,height in grid steps.</param>
    private static Task<FileContentHttpResult> GetSchematicImageAsync(
        Guid id, DesignReader designs, CancellationToken cancellationToken, string? region = null, int? version = null) =>
        GetImageAsync(designs, id, DesignSide.Schematic, region, version, cancellationToken);

    /// <param name="region">What to show: x,y,width,height in mm.</param>
    private static Task<FileContentHttpResult> GetBoardImageAsync(
        Guid id, DesignReader designs, CancellationToken cancellationToken, string? region = null, int? version = null) =>
        GetImageAsync(designs, id, DesignSide.Board, region, version, cancellationToken);

    private static async Task<FileContentHttpResult> GetImageAsync(
        DesignReader designs, Guid id, DesignSide side, string? region, int? version, CancellationToken cancellationToken) =>
        TypedResults.File(
            await designs.GetScreenshotAsync(id, side, ParseRegion(region), version, [], null, cancellationToken), "image/png");

    private static double[]? ParseRegion(string? region) => region?.Split(',')
        .Select(number => double.TryParse(number, CultureInfo.InvariantCulture, out var value)
            ? value
            : throw new DomainException($"The region is four numbers, such as 0,0,40,30; not \"{region}\"."))
        .ToArray();

    private static async Task<Ok<ProjectHistory>> ListVersionsAsync(
        Guid id, DesignReader designs, CancellationToken cancellationToken) =>
        TypedResults.Ok(await designs.GetHistoryAsync(id, cancellationToken));

    private static async Task<Ok<DesignStatus>> EditAsync(
        Guid id, EditRequest request, ProjectEditor editor, CancellationToken cancellationToken) =>
        TypedResults.Ok(await editor.EditAsync(id, request.Version, request.Summary, request.Edits, cancellationToken));

    private static async Task<Ok<DesignStatus>> UndoAsync(
        Guid id, VersionRequest request, ProjectEditor editor, CancellationToken cancellationToken) =>
        TypedResults.Ok(await editor.UndoAsync(id, request.Version, cancellationToken));

    private static async Task<Ok<DesignStatus>> RedoAsync(
        Guid id, VersionRequest request, ProjectEditor editor, CancellationToken cancellationToken) =>
        TypedResults.Ok(await editor.RedoAsync(id, request.Version, cancellationToken));

    private static async Task<Ok<DesignStatus>> RestoreAsync(
        Guid id, int number, VersionRequest request, ProjectEditor editor, CancellationToken cancellationToken) =>
        TypedResults.Ok(await editor.RestoreAsync(id, request.Version, number, cancellationToken));
}

/// <summary>A version with the changes on it that are not saved yet.</summary>
/// <param name="Version">Null for the current one.</param>
/// <param name="Changes">At most one for each setting. Those that cannot be saved as they are, are left out of what comes back.</param>
internal sealed record DraftRequest(int? Version, IReadOnlyList<DraftChange> Changes);

/// <param name="Version">The version the change is based on. It is refused when that is no longer the current one.</param>
internal sealed record VersionRequest(int Version);

/// <param name="Version">The version the edits are based on. They are refused when that is no longer the current one.</param>
/// <param name="Summary">What the edits do, in one line.</param>
internal sealed record EditRequest(int Version, string Summary, IReadOnlyList<DesignEdit> Edits);
