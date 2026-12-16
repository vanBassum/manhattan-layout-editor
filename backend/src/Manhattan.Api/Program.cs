using System.Text.Json.Serialization;
using Manhattan.Api;
using Manhattan.Api.Projects;
using Manhattan.Application;
using Manhattan.Infrastructure;

var builder = WebApplication.CreateBuilder(args);

builder.Services
    .AddApplication()
    .AddInfrastructure(builder.Configuration)
    .AddProblemDetails()
    .AddExceptionHandler<DomainExceptionHandler>()
    .AddOpenApi()
    // A number is always a JSON number, so the generated client says number and not number | string.
    .ConfigureHttpJsonOptions(options => options.SerializerOptions.NumberHandling = JsonNumberHandling.Strict);

var app = builder.Build();

if (app.Configuration.GetValue<bool>("Database:MigrateOnStartup"))
{
    await app.Services.MigrateDatabaseAsync();
}

app.UseExceptionHandler();
app.UseStatusCodePages();

app.MapHealthChecks("/api/health");
app.MapProjects();

// The built viewer (wwwroot in the image). Its routes all load index.html, but an unknown API path is an error.
app.UseStaticFiles();
app.MapFallback("/api/{**path}", () => Results.NotFound()).ExcludeFromDescription();
app.MapFallbackToFile("index.html");

app.Run();
