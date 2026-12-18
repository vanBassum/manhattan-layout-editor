using System.Reflection;

namespace Manhattan.Api;

/// <summary>Which commit is running: to see whether a deployment arrived, and for a client to tell that its tools may have changed.</summary>
internal static class Revision
{
    /// <summary>The first 12 characters of the commit, as in the name of the image; "dev" for a build without one.</summary>
    public static string Current { get; } = Of(
        typeof(Revision).Assembly.GetCustomAttribute<AssemblyInformationalVersionAttribute>()?.InformationalVersion);

    /// <param name="informationalVersion">Such as "1.0.0+6dddacbc98b3…": the build puts the commit after the plus.</param>
    internal static string Of(string? informationalVersion) =>
        informationalVersion?.Split('+', 2) is [_, { Length: > 0 } commit] ? commit[..Math.Min(12, commit.Length)] : "dev";

    /// <summary>The health check, with the commit beside it.</summary>
    public static IEndpointConventionBuilder MapHealth(this IEndpointRouteBuilder endpoints) =>
        endpoints.MapHealthChecks("/api/health", new()
        {
            ResponseWriter = (context, report) => context.Response.WriteAsJsonAsync(
                new { status = report.Status.ToString(), revision = Current }),
        });
}
