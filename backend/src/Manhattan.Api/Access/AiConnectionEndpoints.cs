using System.Security.Claims;
using Manhattan.Application.Access;
using Microsoft.AspNetCore.Http.HttpResults;
using Microsoft.AspNetCore.WebUtilities;

namespace Manhattan.Api.Access;

/// <summary>What somebody who is signed in decides about AI assistants: which ones may come in, and which not any more.</summary>
internal static class AiConnectionEndpoints
{
    public static void MapAiConnections(this IEndpointRouteBuilder endpoints)
    {
        var ai = endpoints.MapGroup("/api").WithTags("Access").ProducesProblem(StatusCodes.Status404NotFound);
        ai.MapGet("/ai-clients/{id}", GetClientAsync).WithName("GetAiClient");
        ai.MapPost("/ai-clients/{id}/allow", AllowAsync).WithName("AllowAiClient")
            .ProducesProblem(StatusCodes.Status400BadRequest);
        ai.MapGet("/ai-connections", ListAsync).WithName("ListAiConnections");
        ai.MapDelete("/ai-connections/{id:guid}", RevokeAsync).WithName("RevokeAiConnection");
    }

    private static async Task<Ok<AiClientSummary>> GetClientAsync(
        string id, AiConnections connections, CancellationToken cancellationToken)
    {
        var client = await connections.GetClientAsync(id, cancellationToken);
        return TypedResults.Ok(new AiClientSummary(client.Name, client.RedirectUris));
    }

    private static async Task<Ok<AiClientAllowed>> AllowAsync(
        string id, AllowAiClientRequest request, ClaimsPrincipal user, AiConnections connections, CancellationToken cancellationToken)
    {
        var code = await connections.AllowAsync(user.AccountId, id, request.RedirectUri, request.CodeChallenge, cancellationToken);
        var answer = new Dictionary<string, string?> { ["code"] = code };
        if (request.State is not null)
        {
            answer["state"] = request.State;
        }

        return TypedResults.Ok(new AiClientAllowed(QueryHelpers.AddQueryString(request.RedirectUri, answer)));
    }

    private static async Task<Ok<AiConnectionSummary[]>> ListAsync(
        ClaimsPrincipal user, AiConnections connections, CancellationToken cancellationToken)
    {
        var all = await connections.ListAsync(user.AccountId, cancellationToken);
        return TypedResults.Ok(all.Select(AiConnectionSummary.From).ToArray());
    }

    private static async Task<NoContent> RevokeAsync(
        Guid id, ClaimsPrincipal user, AiConnections connections, CancellationToken cancellationToken)
    {
        await connections.RevokeAsync(user.AccountId, id, cancellationToken);
        return TypedResults.NoContent();
    }
}

internal sealed record AiClientSummary(string Name, string[] RedirectUris);

/// <param name="CodeChallenge">The SHA-256 of the assistant's code verifier.</param>
/// <param name="State">Goes back to the assistant as it is.</param>
internal sealed record AllowAiClientRequest(string RedirectUri, string CodeChallenge, string? State = null);

/// <param name="ContinueAt">Where the assistant is waiting for the browser.</param>
internal sealed record AiClientAllowed(string ContinueAt);

internal sealed record AiConnectionSummary(
    Guid Id, string Name, DateTimeOffset CreatedAt, DateTimeOffset ExpiresAt, DateTimeOffset? LastUsedAt)
{
    public static AiConnectionSummary From(AiConnection connection) => new(
        connection.Id, connection.Client.Name, connection.CreatedAt, connection.ExpiresAt, connection.LastUsedAt);
}
