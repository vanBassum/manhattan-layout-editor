using Manhattan.Application.Projects;
using Manhattan.Domain.Designs;
using Manhattan.Domain.Projects;

namespace Manhattan.Api.Tests.Simulation;

/// <summary>A repository with one project, whatever the id, to measure a design without a database.</summary>
internal sealed class OneDesign : IProjectRepository
{
    private readonly Project _project;
    private readonly ProjectVersion _version;

    public OneDesign(Design design)
    {
        _project = Project.Create(ProjectName.Parse("Test"), DateTimeOffset.UnixEpoch);
        _version = _project.Commit(design, "Draw", DateTimeOffset.UnixEpoch);
    }

    public Task<Project?> FindAsync(Guid id, CancellationToken cancellationToken) => Task.FromResult<Project?>(_project);

    public Task<ProjectVersion?> FindVersionAsync(Guid projectId, int number, CancellationToken cancellationToken) =>
        Task.FromResult<ProjectVersion?>(_version);

    public Task<IReadOnlyList<Project>> ListAsync(bool deleted, CancellationToken cancellationToken) => throw new NotSupportedException();

    public Task<IReadOnlyList<VersionSummary>> ListVersionsAsync(Guid projectId, CancellationToken cancellationToken) => throw new NotSupportedException();

    public void Add(Project project) => throw new NotSupportedException();

    public void Add(ProjectVersion version) => throw new NotSupportedException();

    public Task<bool> TrySaveAsync(CancellationToken cancellationToken) => throw new NotSupportedException();
}
