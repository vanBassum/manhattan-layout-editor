using Manhattan.Application.Access;
using Manhattan.Application.Drawings;
using Manhattan.Application.Projects;
using Manhattan.Application.Simulation;
using Manhattan.Infrastructure.Access;
using Manhattan.Infrastructure.Drawings;
using Manhattan.Infrastructure.Persistence;
using Manhattan.Infrastructure.Projects;
using Manhattan.Infrastructure.Simulation;
using Microsoft.AspNetCore.DataProtection;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;

namespace Manhattan.Infrastructure;

public static class InfrastructureServices
{
    public static IServiceCollection AddInfrastructure(this IServiceCollection services, IConfiguration configuration)
    {
        // Read on first use: building the OpenAPI document starts the app without a database.
        services.AddDbContext<ManhattanDbContext>(options => options.UseNpgsql(
            configuration.GetConnectionString("App")
            ?? throw new InvalidOperationException("The setting ConnectionStrings:App is missing.")));
        services.AddHealthChecks().AddDbContextCheck<ManhattanDbContext>("database");

        // The keys that encrypt the cookies stay when the container is replaced, so everybody stays signed in.
        services.AddDataProtection().SetApplicationName("manhattan").PersistKeysToDbContext<ManhattanDbContext>();

        services.AddScoped<IProjectRepository, ProjectRepository>();
        services.AddScoped<IAccountRepository, AccountRepository>();
        services.AddScoped<ISessionRepository, SessionRepository>();
        services.AddScoped<IAiConnectionRepository, AiConnectionRepository>();
        services.AddSingleton<IDrawingRenderer, PngRenderer>();
        services.AddSingleton<ICircuitSimulator, NgspiceEngine>();
        return services;
    }

    /// <summary>Brings the database up to the schema of this version.</summary>
    public static async Task MigrateDatabaseAsync(this IServiceProvider services)
    {
        await using var scope = services.CreateAsyncScope();
        await scope.ServiceProvider.GetRequiredService<ManhattanDbContext>().Database.MigrateAsync();
    }
}
