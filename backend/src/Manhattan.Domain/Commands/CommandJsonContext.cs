using System.Text.Json.Serialization;

namespace Manhattan.Domain.Commands;

/// <summary>
/// System.Text.Json for commands, their results and the view, with source generation. Unlike the project
/// (<see cref="Documents.CanonicalJsonContext"/>), command fields are not required: a missing field reaches
/// the domain as null, so the user sees the editor's error text.
/// </summary>
[JsonSourceGenerationOptions(
    PropertyNamingPolicy = JsonKnownNamingPolicy.CamelCase,
    DefaultIgnoreCondition = JsonIgnoreCondition.WhenWritingNull,
    AllowOutOfOrderMetadataProperties = true)]
[JsonSerializable(typeof(ProjectCommand))]
[JsonSerializable(typeof(CommandBatch))]
[JsonSerializable(typeof(CommandResult))]
[JsonSerializable(typeof(View.ProjectView))]
[JsonSerializable(typeof(Interaction.DragSpec))]
public sealed partial class CommandJsonContext : JsonSerializerContext;
