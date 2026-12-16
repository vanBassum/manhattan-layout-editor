using Manhattan.Domain.Projects;

namespace Manhattan.Application.Projects;

public interface IProjectRepository
{
    /// <summary>All projects, the newest first.</summary>
    Task<IReadOnlyList<Project>> ListAsync(CancellationToken cancellationToken);

    Task AddAsync(Project project, CancellationToken cancellationToken);
}
