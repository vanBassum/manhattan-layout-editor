using System.Text.Json;
using System.Text.Json.Nodes;
using Manhattan.Domain.Model;

namespace Manhattan.Domain.Documents;

/// <summary>
/// A project as JSON and back, in the editor's file format (projectFormat.ts), without its checks,
/// migrations or withDefinitions: those come with E5 and run on the JSON before <see cref="FromNode"/>.
/// </summary>
public static class ProjectDocument
{
    public const string FileFormat = "manhattan-layout-editor";
    public const int FileVersion = 10;

    public static JsonNode ToNode(Project project) => JsonSerializer.SerializeToNode(project, CanonicalJsonContext.Default.Project)!;

    /// <summary>Throws <see cref="JsonException"/> when a field is missing or has the wrong type.</summary>
    public static Project FromNode(JsonNode node) =>
        node.Deserialize(CanonicalJsonContext.Default.Project) ?? throw new JsonException("project must be an object");

    /// <summary>projectToFile, byte for byte for a project in the canonical key order.</summary>
    public static string ToFile(Project project) =>
        CanonicalJson.Write(new JsonObject
        {
            ["format"] = FileFormat,
            ["version"] = FileVersion,
            ["project"] = ToNode(project),
        });

    /// <summary>The project in a file of the current version, unchecked.</summary>
    public static Project FromFile(string text)
    {
        var file = CanonicalJson.ReadRaw(text) as JsonObject;
        var project = file?["project"] ?? throw new JsonException("Not a Manhattan project file.");
        return FromNode(project);
    }
}
