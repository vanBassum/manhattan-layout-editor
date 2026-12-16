using Manhattan.Application.Edits;
using Manhattan.Domain.Designs;
using Manhattan.Domain.Projects;

namespace Manhattan.Application.Projects;

/// <summary>
/// Every change to a design goes through here, whoever makes it. A change names the version it is based on and is refused
/// when that is no longer the current one, so nobody overwrites work they have not seen.
/// </summary>
public sealed class ProjectEditor(IProjectRepository projects, ProjectChanges changes, TimeProvider clock)
{
    /// <summary>Makes all edits as one version, or none of them.</summary>
    /// <param name="version">The version the edits are based on.</param>
    /// <param name="summary">What they do, in one line.</param>
    public async Task<DesignStatus> EditAsync(
        Guid id, int version, string? summary, IReadOnlyList<DesignEdit> edits, CancellationToken cancellationToken)
    {
        var project = await OpenAsync(id, version, cancellationToken);
        var current = await projects.GetVersionAsync(project, version, cancellationToken);
        return await CommitAsync(project, DesignEdit.ApplyAll(current.Design, edits), summary, version, cancellationToken);
    }

    /// <summary>Takes the last change back. The version stays, for <see cref="RedoAsync"/>.</summary>
    public async Task<DesignStatus> UndoAsync(Guid id, int version, CancellationToken cancellationToken)
    {
        var project = await OpenAsync(id, version, cancellationToken);
        project.Undo((await projects.GetVersionAsync(project, version, cancellationToken)).Parent);
        return await StepAsync(project, version, cancellationToken);
    }

    /// <summary>Makes the newest change that was taken back from this version again.</summary>
    public async Task<DesignStatus> RedoAsync(Guid id, int version, CancellationToken cancellationToken)
    {
        var project = await OpenAsync(id, version, cancellationToken);
        var versions = await projects.ListVersionsAsync(id, cancellationToken);
        project.Redo(versions.Where(v => v.Parent == version).Select(v => v.Number));
        return await StepAsync(project, version, cancellationToken);
    }

    /// <summary>Makes the design what it was in an older version. That is a new version, so it can be undone as well.</summary>
    public async Task<DesignStatus> RestoreAsync(Guid id, int version, int oldVersion, CancellationToken cancellationToken)
    {
        var project = await OpenAsync(id, version, cancellationToken);
        var old = await projects.GetVersionAsync(project, oldVersion, cancellationToken);
        return await CommitAsync(project, old.Design, $"Back to version {oldVersion}", version, cancellationToken);
    }

    private async Task<Project> OpenAsync(Guid id, int version, CancellationToken cancellationToken)
    {
        var project = await projects.GetAsync(id, cancellationToken);
        return project.CurrentVersion == version ? project : throw await ConflictAsync(project, version, cancellationToken);
    }

    private async Task<DesignStatus> CommitAsync(
        Project project, Design design, string? summary, int basedOn, CancellationToken cancellationToken)
    {
        var version = project.Commit(design, summary, clock.GetUtcNow());
        projects.Add(version);
        await SaveAsync(project, basedOn, cancellationToken);
        return DesignStatus.Of(project, version);
    }

    private async Task<DesignStatus> StepAsync(Project project, int basedOn, CancellationToken cancellationToken)
    {
        var version = await projects.GetVersionAsync(project, project.CurrentVersion, cancellationToken);
        await SaveAsync(project, basedOn, cancellationToken);
        return DesignStatus.Of(project, version);
    }

    private async Task SaveAsync(Project project, int basedOn, CancellationToken cancellationToken)
    {
        if (!await projects.TrySaveAsync(cancellationToken))
        {
            throw await ConflictAsync(
                await projects.GetAsync(project.Id, cancellationToken), basedOn, cancellationToken);
        }

        changes.Publish(project.Id);
    }

    private async Task<VersionConflictException> ConflictAsync(Project project, int basedOn, CancellationToken cancellationToken)
    {
        const int mentioned = 5;
        var versions = (await projects.ListVersionsAsync(project.Id, cancellationToken)).ToDictionary(v => v.Number);
        var since = new List<VersionSummary>();
        for (var v = versions.GetValueOrDefault(project.CurrentVersion);
            v is not null && v.Number > basedOn;
            v = v.Parent is { } parent ? versions.GetValueOrDefault(parent) : null)
        {
            since.Insert(0, v);
        }

        var what = since.Count == 0
            ? versions.ContainsKey(basedOn) ? $"Version {basedOn} was undone." : $"There is no version {basedOn}."
            : $"Changed since: {string.Join("; ", since.TakeLast(mentioned).Select(v => $"{v.Number} \"{v.Summary}\""))}.";
        return new(
            $"\"{project.Name}\" is at version {project.CurrentVersion}, not {basedOn}. {what} Nothing was changed. "
            + $"Read the design again, see whether your change still fits, and make it on version {project.CurrentVersion}.",
            project.CurrentVersion);
    }
}
