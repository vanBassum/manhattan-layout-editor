using Manhattan.Application.Projects;
using Manhattan.Domain.Projects;
using Manhattan.Infrastructure.Persistence;
using Microsoft.EntityFrameworkCore;
using Npgsql;

namespace Manhattan.Infrastructure.Projects;

internal sealed class ProjectRepository(ManhattanDbContext db) : IProjectRepository
{
    public async Task<IReadOnlyList<Project>> ListAsync(bool deleted, CancellationToken cancellationToken) =>
        await db.Projects.AsNoTracking()
            .Where(project => project.DeletedAt != null == deleted)
            .OrderByDescending(project => project.CreatedAt)
            .ThenByDescending(project => project.Id)
            .ToListAsync(cancellationToken);

    public Task<Project?> FindAsync(Guid id, CancellationToken cancellationToken) =>
        db.Projects.FirstOrDefaultAsync(project => project.Id == id, cancellationToken);

    public Task<ProjectVersion?> FindVersionAsync(Guid projectId, int number, CancellationToken cancellationToken) =>
        db.ProjectVersions.AsNoTracking()
            .FirstOrDefaultAsync(version => version.ProjectId == projectId && version.Number == number, cancellationToken);

    public async Task<IReadOnlyList<VersionSummary>> ListVersionsAsync(Guid projectId, CancellationToken cancellationToken) =>
        await db.ProjectVersions
            .Where(version => version.ProjectId == projectId)
            .OrderByDescending(version => version.Number)
            .Select(version => new VersionSummary(version.Number, version.Parent, version.Summary, version.CreatedAt))
            .ToListAsync(cancellationToken);

    public void Add(Project project) => db.Projects.Add(project);

    public void Add(ProjectVersion version) => db.ProjectVersions.Add(version);

    public async Task<bool> TrySaveAsync(CancellationToken cancellationToken)
    {
        try
        {
            await db.SaveChangesAsync(cancellationToken);
            return true;
        }
        catch (DbUpdateException exception) when (
            exception is DbUpdateConcurrencyException
            || exception.InnerException is PostgresException { SqlState: PostgresErrorCodes.UniqueViolation })
        {
            // What was loaded is out of date: the next read has to come from the database.
            db.ChangeTracker.Clear();
            return false;
        }
    }
}
