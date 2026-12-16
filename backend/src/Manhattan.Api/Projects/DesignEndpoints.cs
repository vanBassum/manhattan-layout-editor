using Manhattan.Application.Designs;
using Manhattan.Application.Edits;
using Manhattan.Application.Projects;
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
        design.MapGet("/versions", ListVersionsAsync).WithName("ListVersions");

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

/// <param name="Version">The version the change is based on. It is refused when that is no longer the current one.</param>
internal sealed record VersionRequest(int Version);

/// <param name="Version">The version the edits are based on. They are refused when that is no longer the current one.</param>
/// <param name="Summary">What the edits do, in one line.</param>
internal sealed record EditRequest(int Version, string Summary, IReadOnlyList<DesignEdit> Edits);
