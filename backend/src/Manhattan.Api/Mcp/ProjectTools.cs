using System.ComponentModel;
using Manhattan.Api.Projects;
using Manhattan.Application.Projects;
using ModelContextProtocol.Server;

namespace Manhattan.Api.Mcp;

/// <summary>The projects as a whole. For any tool a project is its name or its id.</summary>
[McpServerToolType]
internal sealed class ProjectTools(IProjectRepository projects, ProjectCatalog catalog)
{
    internal const string ProjectParameter = "The name or the id of the project, from list_projects.";

    [McpServerTool(Name = "list_projects", ReadOnly = true, OpenWorld = false)]
    [Description("Lists the projects, the newest first: id, name, when it was made and the current version.")]
    public async Task<ProjectSummary[]> ListProjects(
        CancellationToken cancellationToken,
        [Description("True lists the projects in the bin instead, for undelete_project.")] bool deleted = false) =>
        [.. (await projects.ListAsync(deleted, cancellationToken)).Select(ProjectSummary.From)];

    [McpServerTool(Name = "create_project", Destructive = false, OpenWorld = false)]
    [Description("Starts a project with an empty design, at version 1. Fill it with edit_design.")]
    public async Task<ProjectSummary> CreateProject(
        [Description("A name of at most 100 characters. Choose one that is not in use, so it can be used to find the project.")]
        string name,
        CancellationToken cancellationToken) =>
        ProjectSummary.From(await catalog.CreateAsync(name, cancellationToken));

    [McpServerTool(Name = "duplicate_project", Destructive = false, OpenWorld = false)]
    [Description("Starts a new project with the design of an existing one, to try something without touching the original. "
        + "The history is not copied.")]
    public async Task<ProjectSummary> DuplicateProject(
        [Description(ProjectParameter)] string project,
        [Description("The name of the new project.")] string name,
        CancellationToken cancellationToken,
        [Description("The version to copy. Left out: the current one.")] int? version = null) =>
        ProjectSummary.From(await catalog.DuplicateAsync(await FindAsync(project, cancellationToken), name, version, cancellationToken));

    [McpServerTool(Name = "rename_project", Destructive = false, Idempotent = true, OpenWorld = false)]
    [Description("Gives a project another name.")]
    public async Task<ProjectSummary> RenameProject(
        [Description(ProjectParameter)] string project,
        [Description("The new name.")] string name,
        CancellationToken cancellationToken) =>
        ProjectSummary.From(await catalog.RenameAsync(await FindAsync(project, cancellationToken), name, cancellationToken));

    [McpServerTool(Name = "delete_project", Destructive = true, Idempotent = true, OpenWorld = false)]
    [Description("Puts a project in the bin, with all its versions. Only do this when the user asks for it. undelete_project takes it out again.")]
    public async Task<ProjectSummary> DeleteProject(
        [Description(ProjectParameter)] string project, CancellationToken cancellationToken) =>
        ProjectSummary.From(await catalog.DeleteAsync(await FindAsync(project, cancellationToken), cancellationToken));

    [McpServerTool(Name = "undelete_project", Destructive = false, Idempotent = true, OpenWorld = false)]
    [Description("Takes a project out of the bin, as it was.")]
    public async Task<ProjectSummary> UndeleteProject(
        [Description("The name or the id of the project, from list_projects with deleted.")] string project,
        CancellationToken cancellationToken) =>
        ProjectSummary.From(await catalog.UndeleteAsync(
            await catalog.FindAsync(project, deleted: true, cancellationToken), cancellationToken));

    private Task<Guid> FindAsync(string project, CancellationToken cancellationToken) =>
        catalog.FindAsync(project, deleted: false, cancellationToken);
}
