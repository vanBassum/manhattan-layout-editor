using Manhattan.Domain.Projects;

namespace Manhattan.Application.Projects;

/// <summary>Loads what has to be there, or says what is missing.</summary>
internal static class ProjectLoading
{
    public static async Task<Project> GetAsync(
        this IProjectRepository projects, Guid id, CancellationToken cancellationToken)
    {
        var project = await projects.FindAsync(id, cancellationToken)
            ?? throw new NotFoundException($"There is no project {id}.");
        return project.DeletedAt is null
            ? project
            : throw new NotFoundException($"The project \"{project.Name}\" ({id}) is in the bin. Take it out to use it again.");
    }

    /// <param name="version">Left out: the current one.</param>
    public static async Task<(Project Project, ProjectVersion Version)> LoadAsync(
        this IProjectRepository projects, Guid id, int? version, CancellationToken cancellationToken)
    {
        var project = await projects.GetAsync(id, cancellationToken);
        return (project, await projects.GetVersionAsync(project, version ?? project.CurrentVersion, cancellationToken));
    }

    public static async Task<ProjectVersion> GetVersionAsync(
        this IProjectRepository projects, Project project, int number, CancellationToken cancellationToken) =>
        await projects.FindVersionAsync(project.Id, number, cancellationToken)
            ?? throw new NotFoundException(
                $"\"{project.Name}\" has no version {number}. Its versions are 1 to {project.LastVersion}.");
}
