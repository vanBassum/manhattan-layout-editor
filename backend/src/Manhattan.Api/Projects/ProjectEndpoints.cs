using Manhattan.Application.Projects;
using Manhattan.Domain.Projects;
using Microsoft.AspNetCore.Http.HttpResults;

namespace Manhattan.Api.Projects;

internal static class ProjectEndpoints
{
    public static void MapProjects(this IEndpointRouteBuilder endpoints)
    {
        var projects = endpoints.MapGroup("/api/projects").WithTags("Projects")
            .ProducesProblem(StatusCodes.Status400BadRequest);
        projects.MapGet("", ListAsync).WithName("ListProjects");
        projects.MapPost("", CreateAsync).WithName("CreateProject");

        var project = projects.MapGroup("/{id:guid}").ProducesProblem(StatusCodes.Status404NotFound);
        project.MapPatch("", RenameAsync).WithName("RenameProject");
        project.MapDelete("", DeleteAsync).WithName("DeleteProject").WithSummary("Puts the project in the bin.");
        project.MapPost("/undelete", UndeleteAsync).WithName("UndeleteProject").WithSummary("Takes the project out of the bin.");
        project.MapPost("/duplicate", DuplicateAsync).WithName("DuplicateProject");
    }

    private static async Task<Ok<ProjectSummary[]>> ListAsync(
        IProjectRepository projects, CancellationToken cancellationToken, bool deleted = false)
    {
        var all = await projects.ListAsync(deleted, cancellationToken);
        return TypedResults.Ok(all.Select(ProjectSummary.From).ToArray());
    }

    private static async Task<Ok<ProjectSummary>> CreateAsync(
        ProjectNameRequest request, ProjectCatalog catalog, CancellationToken cancellationToken) =>
        Summarize(await catalog.CreateAsync(request.Name, cancellationToken));

    private static async Task<Ok<ProjectSummary>> RenameAsync(
        Guid id, ProjectNameRequest request, ProjectCatalog catalog, CancellationToken cancellationToken) =>
        Summarize(await catalog.RenameAsync(id, request.Name, cancellationToken));

    private static async Task<Ok<ProjectSummary>> DeleteAsync(
        Guid id, ProjectCatalog catalog, CancellationToken cancellationToken) =>
        Summarize(await catalog.DeleteAsync(id, cancellationToken));

    private static async Task<Ok<ProjectSummary>> UndeleteAsync(
        Guid id, ProjectCatalog catalog, CancellationToken cancellationToken) =>
        Summarize(await catalog.UndeleteAsync(id, cancellationToken));

    private static async Task<Ok<ProjectSummary>> DuplicateAsync(
        Guid id, DuplicateProjectRequest request, ProjectCatalog catalog, CancellationToken cancellationToken) =>
        Summarize(await catalog.DuplicateAsync(id, request.Name, request.Version, cancellationToken));

    private static Ok<ProjectSummary> Summarize(Project project) => TypedResults.Ok(ProjectSummary.From(project));
}

internal sealed record ProjectNameRequest(string Name);

/// <param name="Version">Left out: the current one.</param>
internal sealed record DuplicateProjectRequest(string Name, int? Version = null);

internal sealed record ProjectSummary(Guid Id, string Name, DateTimeOffset CreatedAt, int Version)
{
    public static ProjectSummary From(Project project) =>
        new(project.Id, project.Name.Value, project.CreatedAt, project.CurrentVersion);
}
