using Manhattan.Domain.Designs;
using Manhattan.Domain.Projects;

namespace Manhattan.Application.Projects;

/// <summary>The projects as a whole: starting, copying, renaming and throwing away.</summary>
public sealed class ProjectCatalog(IProjectRepository projects, TimeProvider clock)
{
    public Task<Project> CreateAsync(string? name, CancellationToken cancellationToken) =>
        StartAsync(name, Design.Empty, "Empty design", cancellationToken);

    /// <summary>Starts a project with the design of another one. The history stays behind.</summary>
    /// <param name="version">Left out: the current one.</param>
    public async Task<Project> DuplicateAsync(Guid id, string? name, int? version, CancellationToken cancellationToken)
    {
        var source = await projects.GetAsync(id, cancellationToken);
        var copied = await projects.GetVersionAsync(source, version ?? source.CurrentVersion, cancellationToken);
        return await StartAsync(
            name, copied.Design, $"Copy of \"{source.Name}\", version {copied.Number}", cancellationToken);
    }

    public Task<Project> RenameAsync(Guid id, string? name, CancellationToken cancellationToken) =>
        ChangeAsync(() => projects.GetAsync(id, cancellationToken), p => p.Rename(ProjectName.Parse(name)), cancellationToken);

    /// <summary>Puts the project in the bin. <see cref="UndeleteAsync"/> takes it out again.</summary>
    public Task<Project> DeleteAsync(Guid id, CancellationToken cancellationToken) =>
        ChangeAsync(() => projects.GetAsync(id, cancellationToken), p => p.Delete(clock.GetUtcNow()), cancellationToken);

    public Task<Project> UndeleteAsync(Guid id, CancellationToken cancellationToken) =>
        ChangeAsync(
            async () => await projects.FindAsync(id, cancellationToken) ?? throw new NotFoundException($"There is no project {id}."),
            p => p.Undelete(),
            cancellationToken);

    private async Task<Project> StartAsync(string? name, Design design, string summary, CancellationToken cancellationToken)
    {
        var now = clock.GetUtcNow();
        var project = Project.Create(ProjectName.Parse(name), now);
        projects.Add(project);
        projects.Add(project.Commit(design, summary, now));
        await projects.TrySaveAsync(cancellationToken);
        return project;
    }

    /// <summary>These changes do not depend on the design, so they are simply repeated when it changed meanwhile.</summary>
    private async Task<Project> ChangeAsync(
        Func<Task<Project>> load, Action<Project> change, CancellationToken cancellationToken)
    {
        Project project;
        do
        {
            project = await load();
            change(project);
        }
        while (!await projects.TrySaveAsync(cancellationToken));

        return project;
    }
}
