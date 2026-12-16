using Manhattan.Api;
using Manhattan.Api.Mcp;
using Manhattan.Api.Projects;
using Manhattan.Application;
using Manhattan.Infrastructure;

var builder = WebApplication.CreateBuilder(args);

builder.Services
    .AddApplication()
    .AddInfrastructure(builder.Configuration)
    .AddProblemDetails()
    .AddExceptionHandler<ErrorHandler>()
    .AddOpenApi(OpenApi.Configure)
    .AddMcp()
    .ConfigureHttpJsonOptions(options => Json.Configure(options.SerializerOptions))
    // A request that cannot be read gets its explanation from the error handler, also in production.
    .Configure<RouteHandlerOptions>(options => options.ThrowOnBadRequest = true);

var app = builder.Build();

if (app.Configuration.GetValue<bool>("Database:MigrateOnStartup"))
{
    await app.Services.MigrateDatabaseAsync();
}

app.UseExceptionHandler();
app.UseStatusCodePages();

app.MapHealthChecks("/api/health");
app.MapProjects();
app.MapDesigns();
app.MapProjectEvents();
app.MapDesignMcp();

// The built viewer (wwwroot in the image). Its routes all load index.html, but an unknown API path is an error.
app.UseStaticFiles();
app.MapFallback("/api/{**path}", () => Results.NotFound()).ExcludeFromDescription();
app.MapFallbackToFile("index.html");

app.Run();
