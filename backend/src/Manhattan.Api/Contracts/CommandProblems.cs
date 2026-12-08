using Manhattan.Domain;

namespace Manhattan.Api.Contracts;

/// <summary>The two refusals of a command batch (main plan §5.2), the same for REST, the hub and MCP.</summary>
public static class CommandProblems
{
    public static IResult RevisionConflict(int currentRevision) =>
        ProblemTypes.Problem(ProblemTypes.RevisionConflict, extensions: new Dictionary<string, object?> { ["currentRevision"] = currentRevision });

    public static IResult InvalidCommand(DomainException error) =>
        ProblemTypes.Problem(ProblemTypes.InvalidCommand, error.Message, new Dictionary<string, object?> { ["commandIndex"] = error.CommandIndex });
}
