using Manhattan.Domain.Designs;

namespace Manhattan.Domain.Projects;

/// <summary>
/// A design with its history. Every change adds a version and none is ever changed or removed, so each can be read back.
/// </summary>
/// <remarks>
/// The versions form a tree: undo only steps back to the version a change was made on. A change after an undo starts a
/// new branch, and what was undone stays.
/// </remarks>
public sealed class Project
{
    public Guid Id { get; }

    public ProjectName Name { get; private set; }

    public DateTimeOffset CreatedAt { get; }

    /// <summary>The version the project is at now.</summary>
    public int CurrentVersion { get; private set; }

    /// <summary>The highest number in use. Not the current version after an undo.</summary>
    public int LastVersion { get; private set; }

    /// <summary>When it was put in the bin; null for a project in use.</summary>
    public DateTimeOffset? DeletedAt { get; private set; }

    private Project(Guid id, ProjectName name, DateTimeOffset createdAt)
    {
        Id = id;
        Name = name;
        CreatedAt = createdAt;
    }

    public static Project Create(ProjectName name, DateTimeOffset now) => new(Guid.CreateVersion7(now), name, now);

    /// <summary>Adds the design as the next version, made from the current one, and makes it current.</summary>
    /// <param name="summary">What changed, in one line.</param>
    public ProjectVersion Commit(Design design, string? summary, DateTimeOffset now)
    {
        int? parent = CurrentVersion == 0 ? null : CurrentVersion;
        var version = new ProjectVersion(Id, LastVersion + 1, parent, design, summary, now);
        CurrentVersion = LastVersion = version.Number;
        return version;
    }

    /// <summary>Steps back to the version that the current one was made from.</summary>
    /// <param name="parent">The parent of the current version.</param>
    public void Undo(int? parent) =>
        CurrentVersion = parent ?? throw new DomainException("There is nothing to undo: this is the first version.");

    /// <summary>Steps forward again to the newest version that was made from the current one.</summary>
    /// <param name="children">The versions that were made from the current one.</param>
    public void Redo(IEnumerable<int> children) =>
        CurrentVersion = RedoTarget(children)
            ?? throw new DomainException($"There is nothing to redo: no change was undone after version {CurrentVersion}.");

    /// <summary>Where <see cref="Redo"/> goes from a version; null when nothing was made from it.</summary>
    /// <param name="children">The versions that were made from it.</param>
    public static int? RedoTarget(IEnumerable<int> children) => children.Select(child => (int?)child).Max();

    public void Rename(ProjectName name) => Name = name;

    public void Delete(DateTimeOffset now) => DeletedAt ??= now;

    public void Undelete() => DeletedAt = null;
}
