using Manhattan.Api.Access;
using Manhattan.Application.Projects;
using Microsoft.AspNetCore.Http.HttpResults;

namespace Manhattan.Api.Projects;

/// <summary>A stream that says which project changed, so that a viewer knows when to read it again.</summary>
internal static class ProjectEvents
{
    public static void MapProjectEvents(this IEndpointRouteBuilder endpoints) =>
        endpoints.MapGet("/api/events", Listen).WithName("ListenToProjects").WithTags("Projects");

    private static ServerSentEventsResult<ProjectChanged> Listen(
        HttpContext context, ProjectChanges changes, SessionTicketStore sessions, IHostApplicationLifetime application)
    {
        // An open stream would otherwise keep the backend from stopping.
        var end = CancellationTokenSource.CreateLinkedTokenSource(context.RequestAborted, application.ApplicationStopping);
        context.Response.RegisterForDispose(end);
        var changed = changes.Listen(end.Token)
            // The stream stays open longer than a session can last. Who is signed out hears nothing any more.
            .TakeWhile(async (_, _) => await sessions.IsOpenAsync(context.User))
            .Select(id => new ProjectChanged(id));
        return TypedResults.ServerSentEvents(changed.Prepend(new(null)));
    }
}

/// <param name="ProjectId">
/// It was made, changed, renamed or thrown away. Null at the start of the stream: anything can have changed before.
/// </param>
internal sealed record ProjectChanged(Guid? ProjectId);
