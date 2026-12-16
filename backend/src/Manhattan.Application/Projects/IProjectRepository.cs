using Manhattan.Domain.Projects;

namespace Manhattan.Application.Projects;

public interface IProjectRepository
{
    /// <summary>The projects in use, or those in the bin; the newest first.</summary>
    Task<IReadOnlyList<Project>> ListAsync(bool deleted, CancellationToken cancellationToken);

    /// <summary>The project, also when it is in the bin. Changes to it are saved by <see cref="TrySaveAsync"/>.</summary>
    Task<Project?> FindAsync(Guid id, CancellationToken cancellationToken);

    Task<ProjectVersion?> FindVersionAsync(Guid projectId, int number, CancellationToken cancellationToken);

    /// <summary>The whole history without the designs, the newest first.</summary>
    Task<IReadOnlyList<VersionSummary>> ListVersionsAsync(Guid projectId, CancellationToken cancellationToken);

    void Add(Project project);

    void Add(ProjectVersion version);

    /// <summary>Saves everything that was added and changed, or nothing.</summary>
    /// <returns>False when somebody else changed the project since it was loaded.</returns>
    Task<bool> TrySaveAsync(CancellationToken cancellationToken);
}

/// <param name="Parent">The version it was made from; null for the first.</param>
/// <param name="Summary">What changed.</param>
public sealed record VersionSummary(int Number, int? Parent, string Summary, DateTimeOffset CreatedAt);
