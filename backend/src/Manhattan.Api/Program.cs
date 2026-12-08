using System.Text.Json.Serialization;
using Manhattan.Api.Auth;
using Manhattan.Api.Contracts;
using Manhattan.Api.Data;
using Manhattan.Api.Health;
using Manhattan.Api.ImportExport;
using Manhattan.Api.Interaction;
using Manhattan.Api.Mcp;
using Manhattan.Api.OAuth;
using Manhattan.Api.Projects;
using Manhattan.Api.Simulations;
using Microsoft.AspNetCore.HttpOverrides;
using Microsoft.EntityFrameworkCore;

var builder = WebApplication.CreateBuilder(args);
var config = builder.Configuration;

builder.WebHost.ConfigureKestrel(o => o.AddServerHeader = false);

builder.Services.AddDbContext<ManhattanDbContext>(o => o.UseNpgsql(config.GetConnectionString("App")));
builder.Services.AddSingleton(TimeProvider.System);
builder.Services.AddProblemDetails();
// Numbers are JSON numbers, as in the editor: never quoted, so the generated TS types say number.
builder.Services.ConfigureHttpJsonOptions(o => o.SerializerOptions.NumberHandling = JsonNumberHandling.Strict);
builder.Services.AddOpenApi(o => o.AddDocumentTransformer<ContractSchemas>());
builder.Services.Configure<ForwardedHeadersOptions>(o =>
    o.ForwardedHeaders = ForwardedHeaders.XForwardedFor | ForwardedHeaders.XForwardedProto | ForwardedHeaders.XForwardedHost);
builder.Services.AddAuthentication();
builder.Services.AddAuthorization();

builder.Services
    .AddManhattanAuth()
    .AddManhattanOAuth()
    .AddManhattanProjects()
    .AddManhattanSimulations()
    .AddManhattanInteraction()
    .AddManhattanImportExport()
    .AddManhattanMcp();

var app = builder.Build();

if (config.GetValue("Database:MigrateOnStartup", false))
{
    await using var scope = app.Services.CreateAsyncScope();
    await scope.ServiceProvider.GetRequiredService<ManhattanDbContext>().Database.MigrateAsync();
}

if (!app.Environment.IsDevelopment())
{
    app.UseExceptionHandler();
    app.UseHsts();
}

// This order is fixed (parallelle-werkpakketten.md §3.5): the scheme and host the proxy saw decide
// cookies and redirects, and the CSRF check needs to know who is signed in.
app.UseForwardedHeaders();
app.UseAuthentication();
app.UseAuthorization();
app.UseManhattanCsrf();

if (app.Environment.IsDevelopment())
{
    app.MapOpenApi("/api/openapi/{documentName}.json");
}

app.MapHealth();
app.MapAuth();
app.MapOAuth();
app.MapProjects();
app.MapSimulations();
app.MapInteraction();
app.MapImportExport();
app.MapMcp();

app.Run();
