using System.Text.Json.Nodes;
using Manhattan.Domain.Model;
using Manhattan.Domain.View;

namespace Manhattan.Domain.Commands;

/// <summary>
/// Commands applied together, all or nothing, as one revision (main plan §5.2).
/// </summary>
/// <param name="ExpectedRevision">The head the caller saw; null applies the commands to the current head.</param>
/// <param name="DryRun">Runs the commands and answers with the result, without saving it.</param>
public sealed record CommandBatch(int? ExpectedRevision, bool DryRun, IReadOnlyList<ProjectCommand> Commands);

/// <summary>The answer to a batch: the new revision, one result per command, and what changed in the view.</summary>
public sealed record CommandResult(int Revision, IReadOnlyList<JsonNode?> Results, ViewDelta View, ProblemList Problems);

/// <summary>What a command may not take from the machine itself, so that running it is repeatable.</summary>
public sealed record CommandContext(Func<Guid> NewGuid, DateTimeOffset Now);

/// <summary>The project after a batch, and the result of each command (null for one without a result).</summary>
public sealed record CommandOutcome(Project Project, IReadOnlyList<JsonNode?> Results);
