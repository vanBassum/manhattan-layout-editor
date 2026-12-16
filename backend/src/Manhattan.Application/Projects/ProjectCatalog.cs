using Manhattan.Domain;
using Manhattan.Domain.Designs;
using Manhattan.Domain.Projects;

namespace Manhattan.Application.Projects;

/// <summary>The projects as a whole: starting, copying, renaming and throwing away.</summary>
public sealed class ProjectCatalog(IProjectRepository projects, ProjectChanges changes, TimeProvider clock)
{
    /// <summary>The id of the project that somebody means by its name or id, among those in use or those in the bin.</summary>
    public async Task<Guid> FindAsync(string nameOrId, bool deleted, CancellationToken cancellationToken)
    {
        const int mentioned = 20;
        var all = await projects.ListAsync(deleted, cancellationToken);
        var found = all.Where(project => Guid.TryParse(nameOrId, out var id)
            ? project.Id == id
            : project.Name.Value.Equals(nameOrId.Trim(), StringComparison.OrdinalIgnoreCase)).ToList();
        var where = deleted ? " in the bin" : "";
        return found switch
        {
            [var one] => one.Id,
            [] when all.Count == 0 => throw new NotFoundException($"There is no project \"{nameOrId}\"{where}: there are none."),
            [] => throw new NotFoundException(
                $"There is no project \"{nameOrId}\"{where}. There are: {string.Join(", ", all.Take(mentioned).Select(p => $"\"{p.Name}\""))}"
                + $"{(all.Count > mentioned ? ", and more" : "")}."),
            _ => throw new DomainException(
                $"There are {found.Count} projects called \"{nameOrId}\"{where}. Use the id of the one you mean: {string.Join(", ", found.Select(p => p.Id))}."),
        };
    }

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
        changes.Publish(project.Id);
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

        changes.Publish(project.Id);
        return project;
    }
}
