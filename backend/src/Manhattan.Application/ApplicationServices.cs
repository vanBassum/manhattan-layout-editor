using Manhattan.Application.Access;
using Manhattan.Application.Designs;
using Manhattan.Application.Projects;
using Microsoft.Extensions.DependencyInjection;

namespace Manhattan.Application;

public static class ApplicationServices
{
    public static IServiceCollection AddApplication(this IServiceCollection services) =>
        services
            .AddSingleton(TimeProvider.System)
            .AddSingleton<ProjectChanges>()
            .AddScoped<ProjectCatalog>()
            .AddScoped<ProjectEditor>()
            .AddScoped<DesignReader>()
            .AddScoped<Admission>()
            .AddScoped<Sessions>()
            .AddScoped<AiConnections>();
}
