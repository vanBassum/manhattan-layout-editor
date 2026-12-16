namespace Manhattan.Domain.Projects;

public sealed class Project
{
    public Guid Id { get; }

    public ProjectName Name { get; }

    public DateTimeOffset CreatedAt { get; }

    private Project(Guid id, ProjectName name, DateTimeOffset createdAt)
    {
        Id = id;
        Name = name;
        CreatedAt = createdAt;
    }

    public static Project Create(ProjectName name, DateTimeOffset now) => new(Guid.CreateVersion7(now), name, now);
}
