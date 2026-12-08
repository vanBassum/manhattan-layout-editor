using System.Globalization;
using System.Text.Json;
using System.Text.Json.Nodes;
using Manhattan.Domain.Documents;

namespace Manhattan.Golden;

/// <summary>
/// The tagged encoding of the golden corpus (WP plan §3.2): JSON for everything plain, and tags for what
/// JSON cannot hold: {"$n":"-0"|"NaN"|"Infinity"|"-Infinity"}, {"$u":1} for undefined, {"$map":[[k,v],…]},
/// {"$set":[…]} and {"$fixture":"name"} for a project file.
/// </summary>
public static class GoldenCodec
{
    /// <summary>
    /// Turns the tags into values: $n into a double and $fixture into the file's JSON. An undefined object
    /// property is dropped, as C# leaves out a missing field. Undefined elsewhere, $map and $set stay tagged:
    /// see <see cref="IsUndefined"/>, <see cref="MapEntries"/> and <see cref="SetItems"/>.
    /// </summary>
    public static JsonNode? Decode(JsonNode? node, string? fixturesDirectory = null)
    {
        switch (node)
        {
            case JsonObject obj when obj.Count == 1 && obj["$n"] is JsonValue special:
                return JsonValue.Create(SpecialNumber(special.GetValue<string>()));
            case JsonObject obj when obj.Count == 1 && obj["$fixture"] is JsonValue fixture:
                return LoadFixture(fixture.GetValue<string>(), fixturesDirectory);
            case JsonObject obj:
                var decoded = new JsonObject();
                foreach (var (key, value) in obj)
                    if (!IsUndefined(value)) decoded[key] = Decode(value, fixturesDirectory);
                return decoded;
            case JsonArray array:
                var items = new JsonArray();
                foreach (var item in array) items.Add(Decode(item, fixturesDirectory));
                return items;
            default:
                return node?.DeepClone();
        }
    }

    /// <summary>
    /// Writes a C# result in the tagged encoding: -0, NaN and the infinities as $n, every other number as a
    /// double.
    /// </summary>
    public static JsonNode? Encode(JsonNode? node)
    {
        switch (node)
        {
            case JsonObject obj:
                var encoded = new JsonObject();
                foreach (var (key, value) in obj) encoded[key] = Encode(value);
                return encoded;
            case JsonArray array:
                var items = new JsonArray();
                foreach (var item in array) items.Add(Encode(item));
                return items;
            case JsonValue value when value.GetValueKind() == JsonValueKind.Number:
                var number = ToDouble(value);
                var isNegativeZero = number == 0 && double.IsNegative(number);
                return double.IsFinite(number) && !isNegativeZero
                    ? JsonValue.Create(number)
                    : new JsonObject { ["$n"] = SpecialName(number) };
            default:
                return node?.DeepClone();
        }
    }

    public static bool IsUndefined(JsonNode? node) => node is JsonObject obj && obj.Count == 1 && obj.ContainsKey("$u");

    /// <summary>The entries of a tagged Map, in iteration order.</summary>
    public static IEnumerable<(JsonNode? Key, JsonNode? Value)> MapEntries(JsonNode? node) =>
        Tagged(node, "$map").Select(entry => (entry!.AsArray()[0], entry.AsArray()[1]));

    /// <summary>The items of a tagged Set, in iteration order.</summary>
    public static IEnumerable<JsonNode?> SetItems(JsonNode? node) => Tagged(node, "$set");

    public static JsonNode Map(IEnumerable<(JsonNode? Key, JsonNode? Value)> entries) =>
        new JsonObject { ["$map"] = new JsonArray([.. entries.Select(e => (JsonNode)new JsonArray(e.Key, e.Value))]) };

    public static JsonNode Set(IEnumerable<JsonNode?> items) => new JsonObject { ["$set"] = new JsonArray([.. items]) };

    public static JsonNode Undefined() => new JsonObject { ["$u"] = 1 };

    /// <summary>The double a number node holds, whatever CLR type it was made from.</summary>
    public static double ToDouble(JsonValue value)
    {
        if (value.TryGetValue<double>(out var d)) return d;
        if (value.TryGetValue<int>(out var i)) return i;
        if (value.TryGetValue<long>(out var l)) return l;
        if (value.TryGetValue<float>(out var f)) return f;
        if (value.TryGetValue<decimal>(out var m)) return (double)m;
        if (value.TryGetValue<JsonElement>(out var element)) return element.GetDouble();
        return double.Parse(value.ToJsonString(), NumberStyles.Float, CultureInfo.InvariantCulture);
    }

    static JsonArray Tagged(JsonNode? node, string tag) =>
        node is JsonObject obj && obj.Count == 1 && obj[tag] is JsonArray items
            ? items
            : throw new JsonException($"expected a {tag} value, got {node?.ToJsonString() ?? "null"}");

    static double SpecialNumber(string name) => name switch
    {
        "-0" => -0.0,
        "NaN" => double.NaN,
        "Infinity" => double.PositiveInfinity,
        "-Infinity" => double.NegativeInfinity,
        _ => throw new JsonException($"unknown $n value \"{name}\""),
    };

    static string SpecialName(double number) =>
        double.IsNaN(number) ? "NaN"
        : double.IsPositiveInfinity(number) ? "Infinity"
        : double.IsNegativeInfinity(number) ? "-Infinity"
        : "-0";

    static JsonNode? LoadFixture(string name, string? fixturesDirectory)
    {
        var directory = fixturesDirectory ?? GoldenCorpus.FixturesDirectory;
        return CanonicalJson.ReadRaw(File.ReadAllText(Path.Combine(directory, name + ".json")));
    }
}
