using Manhattan.Application.Projects;
using Manhattan.Domain.Projects;
using Manhattan.Infrastructure.Persistence;
using Microsoft.EntityFrameworkCore;

namespace Manhattan.Infrastructure.Projects;

internal sealed class ProjectRepository(ManhattanDbContext db) : IProjectRepository
{
    public async Task<IReadOnlyList<Project>> ListAsync(CancellationToken cancellationToken) =>
        await db.Projects.AsNoTracking()
            .OrderByDescending(project => project.CreatedAt)
            .ThenByDescending(project => project.Id)
            .ToListAsync(cancellationToken);

    public async Task AddAsync(Project project, CancellationToken cancellationToken)
    {
        db.Projects.Add(project);
        await db.SaveChangesAsync(cancellationToken);
    }
}
