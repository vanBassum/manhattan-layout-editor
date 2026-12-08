using Manhattan.Api.Data;

namespace Manhattan.Api.Health;

public static class HealthEndpoints
{
    /// <summary>200 while the database answers, 503 when it does not.</summary>
    public static IEndpointRouteBuilder MapHealth(this IEndpointRouteBuilder endpoints)
    {
        endpoints.MapGet("/api/health", async (ManhattanDbContext db, CancellationToken cancellationToken) =>
                await db.Database.CanConnectAsync(cancellationToken)
                    ? Results.Ok(new HealthStatus("ok"))
                    : Results.Json(new HealthStatus("database unavailable"), statusCode: StatusCodes.Status503ServiceUnavailable))
            .ExcludeFromDescription();
        return endpoints;
    }

    sealed record HealthStatus(string Status);
}
