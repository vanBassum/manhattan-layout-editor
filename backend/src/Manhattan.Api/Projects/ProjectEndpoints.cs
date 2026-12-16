using Manhattan.Application.Projects;
using Manhattan.Domain.Projects;
using Microsoft.AspNetCore.Http.HttpResults;

namespace Manhattan.Api.Projects;

internal static class ProjectEndpoints
{
    public static void MapProjects(this IEndpointRouteBuilder endpoints)
    {
        var projects = endpoints.MapGroup("/api/projects").WithTags("Projects");
        projects.MapGet("", ListAsync).WithName("ListProjects");
        projects.MapPost("", CreateAsync).WithName("CreateProject").ProducesProblem(StatusCodes.Status400BadRequest);
    }

    private static async Task<Ok<ProjectSummary[]>> ListAsync(
        IProjectRepository projects, CancellationToken cancellationToken)
    {
        var all = await projects.ListAsync(cancellationToken);
        return TypedResults.Ok(all.Select(ProjectSummary.From).ToArray());
    }

    private static async Task<Ok<ProjectSummary>> CreateAsync(
        CreateProjectRequest request, CreateProject createProject, CancellationToken cancellationToken) =>
        TypedResults.Ok(ProjectSummary.From(await createProject.ExecuteAsync(request.Name, cancellationToken)));
}

internal sealed record CreateProjectRequest(string Name);

internal sealed record ProjectSummary(Guid Id, string Name, DateTimeOffset CreatedAt)
{
    public static ProjectSummary From(Project project) => new(project.Id, project.Name.Value, project.CreatedAt);
}
