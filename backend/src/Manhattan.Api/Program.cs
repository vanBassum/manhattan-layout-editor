using Manhattan.Api;
using Manhattan.Api.Access;
using Manhattan.Api.Mcp;
using Manhattan.Api.Projects;
using Manhattan.Api.Security;
using Manhattan.Application;
using Manhattan.Infrastructure;

var builder = WebApplication.CreateBuilder(args);
builder.WebHost.ConfigureKestrel(options => options.AddServerHeader = false);

builder.Services
    .AddApplication()
    .AddInfrastructure(builder.Configuration)
    .AddReverseProxy(builder.Configuration)
    .AddRateLimits()
    .AddSignIn(builder.Configuration, builder.Environment)
    .AddProblemDetails()
    .AddExceptionHandler<ErrorHandler>()
    .AddOpenApi(OpenApi.Configure)
    .AddMcp()
    .ConfigureHttpJsonOptions(options => Json.Configure(options.SerializerOptions))
    // A request that cannot be read gets its explanation from the error handler, also in production.
    .Configure<RouteHandlerOptions>(options => options.ThrowOnBadRequest = true);
builder.PrepareForBuild();

var app = builder.Build();

if (app.Configuration.GetValue<bool>("Database:MigrateOnStartup"))
{
    await app.Services.MigrateDatabaseAsync();
}

app.UseForwardedHeaders();
app.UseSecurityHeaders();
app.UseExceptionHandler();
app.UseStatusCodePages();
if (!app.Environment.IsDevelopment())
{
    app.UseHsts();
}

app.UseViewerFiles();
app.UseRouting();
app.UseRateLimiter();
app.UseMiddleware<CrossSiteProtection>();
app.UseAuthentication();
app.UseAuthorization();

app.MapHealthChecks("/api/health").AllowAnonymous();
app.MapSignIn();
app.MapOAuth();
app.MapAiConnections();
app.MapProjects();
app.MapDesigns();
app.MapSimulation();
app.MapProjectEvents();
app.MapDesignMcp();
app.MapViewerPages();

app.Run();
