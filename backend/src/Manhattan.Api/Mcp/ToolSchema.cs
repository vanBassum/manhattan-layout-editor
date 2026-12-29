using System.Globalization;
using System.Text.Json;
using System.Text.Json.Nodes;
using Manhattan.Application.Edits;

namespace Manhattan.Api.Mcp;

/// <summary>
/// The SDK describes a type that is used twice only once, and points to it from the other place. Not every client follows
/// that, and a model reads it badly, so here everything is written out where it is used.
/// </summary>
internal static class ToolSchema
{
    public static JsonElement WriteOut(JsonElement schema)
    {
        var root = JsonNode.Parse(schema.GetRawText())!;
        return JsonSerializer.SerializeToElement(WriteOut(root, root));
    }

    private static JsonNode? WriteOut(JsonNode? node, JsonNode root)
    {
        switch (node)
        {
            case JsonObject item when item["$ref"]?.GetValue<string>() is { } reference:
                var target = WriteOut(Follow(reference, root), root)!.AsObject();
                if (item["description"] is { } description)
                {
                    target["description"] = description.DeepClone();
                }

                return target;
            case JsonObject item:
                return new JsonObject(item.Select(field => KeyValuePair.Create(field.Key, WriteOut(field.Value, root))));
            case JsonArray list:
                return new JsonArray([.. list.Select(item => WriteOut(item, root))]);
            default:
                return node?.DeepClone();
        }
    }

    /// <summary>
    /// Temporary edits by their names only: they have the fields that edit_design gives them. Written out in full they
    /// would make every tool that measures as long as edit_design, and the list of tools four times as long.
    /// </summary>
    public static JsonElement WithShortEdits(JsonElement schema, string parameter)
    {
        var root = JsonNode.Parse(schema.GetRawText())!;
        if (root["properties"]?[parameter] is JsonObject edits)
        {
            edits["type"] = new JsonArray("array", "null");
            edits["items"] = new JsonObject
            {
                ["type"] = "object",
                ["description"] = "An edit with the fields that edit_design describes for its type.",
                ["properties"] = new JsonObject { ["type"] = new JsonObject { ["enum"] = new JsonArray([.. CircuitEdit.Types.Select(type => JsonValue.Create(type))]) } },
                ["required"] = new JsonArray("type"),
            };
            edits.Remove("anyOf");
        }

        return JsonSerializer.SerializeToElement(root);
    }

    /// <summary>A sweep is as long as all edits by their names. One tool describes it, and the others point there.</summary>
    public static JsonElement WithShortSweeps(JsonElement schema)
    {
        var root = JsonNode.Parse(schema.GetRawText())!;
        foreach (var properties in new[] { root["properties"], root["properties"]?["at"]?["properties"] })
        {
            if (properties?["sweep"] is JsonObject sweep)
            {
                properties["sweep"] = new JsonObject
                {
                    ["type"] = new JsonArray("object", "null"),
                    ["description"] = $"{sweep["description"]} It has the fields that {SimulationTools.MeasureSweepTool} describes for sweep.",
                };
            }
        }

        return JsonSerializer.SerializeToElement(root);
    }

    /// <param name="reference">A path from the root, such as "#/properties/edits/items".</param>
    private static JsonNode? Follow(string reference, JsonNode root) =>
        reference.Split('/').Skip(1).Aggregate<string, JsonNode?>(
            root, (node, step) => node is JsonArray list ? list[int.Parse(step, CultureInfo.InvariantCulture)] : node![step]);
}
