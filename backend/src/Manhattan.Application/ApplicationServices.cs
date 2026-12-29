using Manhattan.Application.Access;
using Manhattan.Application.Designs;
using Manhattan.Application.Drafts;
using Manhattan.Application.Projects;
using Manhattan.Application.Simulation;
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
            .AddScoped<DraftReader>()
            .AddScoped<OperatingPoint>()
            .AddScoped<IPointAnalysis>(services => services.GetRequiredService<OperatingPoint>())
            .AddScoped<SweepRunner>()
            .AddScoped<BenchRun>()
            .AddScoped<AcAnalysis>()
            .AddScoped<TransientAnalysis>()
            .AddScoped<Plots>()
            .AddScoped<Admission>()
            .AddScoped<Sessions>()
            .AddScoped<AiConnections>();
}
