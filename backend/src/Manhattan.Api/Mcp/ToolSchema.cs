using System.Globalization;
using System.Text.Json;
using System.Text.Json.Nodes;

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

    /// <param name="reference">A path from the root, such as "#/properties/edits/items".</param>
    private static JsonNode? Follow(string reference, JsonNode root) =>
        reference.Split('/').Skip(1).Aggregate<string, JsonNode?>(
            root, (node, step) => node is JsonArray list ? list[int.Parse(step, CultureInfo.InvariantCulture)] : node![step]);
}
