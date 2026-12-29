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
    // The proxy in front of it does not do this. A stream of events is left as it is, so that nothing in it waits.
    .AddResponseCompression(options => options.EnableForHttps = true)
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

app.UseResponseCompression();
app.UseViewerFiles();
app.UseRouting();
app.UseRateLimiter();
app.UseMiddleware<CrossSiteProtection>();
app.UseAuthentication();
app.UseAuthorization();

app.MapHealth().AllowAnonymous();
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
