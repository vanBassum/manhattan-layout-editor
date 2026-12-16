using System.Threading.RateLimiting;

namespace Manhattan.Api.Security;

/// <summary>How often one address may ask, to slow down guessing.</summary>
internal static class RateLimits
{
    /// <summary>For what can be asked without being signed in and is worth an attempt.</summary>
    public const string SignIn = "sign-in";

    public static IServiceCollection AddRateLimits(this IServiceCollection services) =>
        services.AddRateLimiter(options =>
        {
            options.RejectionStatusCode = StatusCodes.Status429TooManyRequests;
            options.GlobalLimiter = PartitionedRateLimiter.Create<HttpContext, string>(context => PerMinute(context, 6000));
            options.AddPolicy(SignIn, context => PerMinute(context, 20));
        });

    private static RateLimitPartition<string> PerMinute(HttpContext context, int requests) =>
        RateLimitPartition.GetFixedWindowLimiter(
            context.Connection.RemoteIpAddress?.ToString() ?? "",
            _ => new() { PermitLimit = requests, Window = TimeSpan.FromMinutes(1) });
}
