using System.Text.Json.Serialization;
using Manhattan.Domain.Model;

namespace Manhattan.Domain.Documents;

/// <summary>
/// System.Text.Json for the model, with source generation (no reflection in the domain). Property names
/// are camelCase and a null optional field is left out, as the editor leaves out an undefined one. Reading
/// is strict about missing and null required fields; the editor's own checks (E5) run before this.
/// </summary>
[JsonSourceGenerationOptions(
    PropertyNamingPolicy = JsonKnownNamingPolicy.CamelCase,
    DefaultIgnoreCondition = JsonIgnoreCondition.WhenWritingNull,
    AllowOutOfOrderMetadataProperties = true,
    RespectNullableAnnotations = true,
    RespectRequiredConstructorParameters = true)]
[JsonSerializable(typeof(Project))]
[JsonSerializable(typeof(BuiltProject))]
[JsonSerializable(typeof(Selection))]
public sealed partial class CanonicalJsonContext : JsonSerializerContext;
