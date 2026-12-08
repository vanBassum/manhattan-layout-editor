namespace Manhattan.Api.Projects;

/// <summary>Where WP-ST (projects, revisions, commands, undo) plugs into Program.cs. Empty until that work package fills it.</summary>
public static class ProjectsModule
{
    public static IServiceCollection AddManhattanProjects(this IServiceCollection services) => services;

    public static IEndpointRouteBuilder MapProjects(this IEndpointRouteBuilder endpoints) => endpoints;
}
