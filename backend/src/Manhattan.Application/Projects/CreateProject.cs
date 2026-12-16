using Manhattan.Domain.Projects;

namespace Manhattan.Application.Projects;

/// <summary>Starts an empty project.</summary>
public sealed class CreateProject(IProjectRepository projects, TimeProvider clock)
{
    public async Task<Project> ExecuteAsync(string? name, CancellationToken cancellationToken)
    {
        var project = Project.Create(ProjectName.Parse(name), clock.GetUtcNow());
        await projects.AddAsync(project, cancellationToken);
        return project;
    }
}
