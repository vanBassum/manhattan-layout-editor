using System.Globalization;
using System.Text;
using System.Text.Json;
using System.Text.Json.Nodes;
using Manhattan.Domain.Numerics;

namespace Manhattan.Domain.Documents;

/// <summary>
/// JSON as JavaScript reads and writes it: JSON.parse and JSON.stringify(x, null, 2). Every object is in
/// JS key order (<see cref="JsKeyOrder"/>) and every number is a double, so writing what was read gives the
/// editor's bytes back (main plan §11.2 #2, #9, #18).
/// </summary>
public static class CanonicalJson
{
    /// <summary>
    /// JSON.parse: a repeated key keeps its first place and takes its last value, "-0" stays -0, a number
    /// too large for a double becomes Infinity. Throws <see cref="JsonException"/> on text that is not JSON.
    /// Known difference: an escaped lone surrogate ("\ud800"), which JS accepts, is rejected.
    /// </summary>
    public static JsonNode? ReadRaw(string text)
    {
        var reader = new Utf8JsonReader(Encoding.UTF8.GetBytes(text), new JsonReaderOptions { MaxDepth = 1000 });
        try
        {
            if (!reader.Read()) throw new JsonException("Unexpected end of JSON input");
            var value = ReadValue(ref reader);
            if (reader.Read()) throw new JsonException("Unexpected text after the JSON value");
            return value;
        }
        catch (InvalidOperationException e)
        {
            throw new JsonException(e.Message, e);
        }
    }

    // Recursive: MaxDepth keeps the nesting well within the stack.
    static JsonNode? ReadValue(ref Utf8JsonReader reader)
    {
        switch (reader.TokenType)
        {
            case JsonTokenType.StartObject:
                var properties = new List<KeyValuePair<string, JsonNode?>>();
                var positions = new Dictionary<string, int>(StringComparer.Ordinal);
                while (reader.Read() && reader.TokenType != JsonTokenType.EndObject)
                {
                    var key = reader.GetString()!;
                    reader.Read();
                    var value = ReadValue(ref reader);
                    if (positions.TryGetValue(key, out var at)) properties[at] = new(key, value);
                    else
                    {
                        positions.Add(key, properties.Count);
                        properties.Add(new(key, value));
                    }
                }
                return new JsonObject(JsKeyOrder.Ordered(properties));
            case JsonTokenType.StartArray:
                var items = new JsonArray();
                while (reader.Read() && reader.TokenType != JsonTokenType.EndArray) items.Add(ReadValue(ref reader));
                return items;
            case JsonTokenType.String:
                return JsonValue.Create(reader.GetString());
            case JsonTokenType.Number:
                return JsonValue.Create(ParseNumber(reader.ValueSpan));
            case JsonTokenType.True:
                return JsonValue.Create(true);
            case JsonTokenType.False:
                return JsonValue.Create(false);
            case JsonTokenType.Null:
                return null;
            default:
                throw new JsonException($"Unexpected token {reader.TokenType}");
        }
    }

    // double.Parse rounds correctly, as JS does, keeps -0, and gives Infinity on overflow.
    static double ParseNumber(ReadOnlySpan<byte> utf8) => double.Parse(utf8, NumberStyles.Float, CultureInfo.InvariantCulture);

    /// <summary>
    /// JSON.stringify(node, null, 2): two spaces of indentation, keys in JS key order, numbers as
    /// <see cref="JsNumber.ToString(double)"/> and non-finite numbers as null.
    /// </summary>
    public static string Write(JsonNode? node)
    {
        var text = new StringBuilder();
        WriteValue(text, node, "");
        return text.ToString();
    }

    static void WriteValue(StringBuilder text, JsonNode? node, string indent)
    {
        switch (node)
        {
            case null:
                text.Append("null");
                break;
            case JsonObject obj:
                if (obj.Count == 0)
                {
                    text.Append("{}");
                    break;
                }
                var inner = indent + "  ";
                text.Append('{');
                var first = true;
                foreach (var (key, value) in JsKeyOrder.Ordered(obj))
                {
                    text.Append(first ? "\n" : ",\n").Append(inner);
                    first = false;
                    WriteString(text, key);
                    text.Append(": ");
                    WriteValue(text, value, inner);
                }
                text.Append('\n').Append(indent).Append('}');
                break;
            case JsonArray array:
                if (array.Count == 0)
                {
                    text.Append("[]");
                    break;
                }
                var itemIndent = indent + "  ";
                text.Append('[');
                for (var i = 0; i < array.Count; i++)
                {
                    text.Append(i == 0 ? "\n" : ",\n").Append(itemIndent);
                    WriteValue(text, array[i], itemIndent);
                }
                text.Append('\n').Append(indent).Append(']');
                break;
            case JsonValue value:
                WritePrimitive(text, value);
                break;
        }
    }

    static void WritePrimitive(StringBuilder text, JsonValue value)
    {
        switch (value.GetValueKind())
        {
            case JsonValueKind.String:
                WriteString(text, value.GetValue<string>());
                break;
            case JsonValueKind.True:
                text.Append("true");
                break;
            case JsonValueKind.False:
                text.Append("false");
                break;
            case JsonValueKind.Number:
                var number = NumberOf(value);
                text.Append(double.IsFinite(number) ? JsNumber.ToString(number) : "null");
                break;
            default:
                text.Append("null");
                break;
        }
    }

    /// <summary>
    /// The number a node holds, as a double. A node from System.Text.Json holds its JSON text (always
    /// finite); one made here or by hand holds a CLR number.
    /// </summary>
    static double NumberOf(JsonValue value)
    {
        if (value.TryGetValue<double>(out var d)) return d;
        if (value.TryGetValue<JsonElement>(out var element)) return ParseNumber(Encoding.UTF8.GetBytes(element.GetRawText()));
        return double.Parse(value.ToJsonString(), NumberStyles.Float, CultureInfo.InvariantCulture);
    }

    /// <summary>A JSON string as JSON.stringify writes it: only quote, backslash, controls and lone surrogates escaped.</summary>
    static void WriteString(StringBuilder text, string s)
    {
        text.Append('"');
        for (var i = 0; i < s.Length; i++)
        {
            var c = s[i];
            switch (c)
            {
                case '"': text.Append("\\\""); break;
                case '\\': text.Append("\\\\"); break;
                case '\b': text.Append("\\b"); break;
                case '\f': text.Append("\\f"); break;
                case '\n': text.Append("\\n"); break;
                case '\r': text.Append("\\r"); break;
                case '\t': text.Append("\\t"); break;
                default:
                    if (c < ' ' || IsLoneSurrogate(s, i)) text.Append("\\u").Append(((int)c).ToString("x4", CultureInfo.InvariantCulture));
                    else text.Append(c);
                    break;
            }
        }
        text.Append('"');
    }

    static bool IsLoneSurrogate(string s, int i) =>
        char.IsHighSurrogate(s[i]) ? i + 1 == s.Length || !char.IsLowSurrogate(s[i + 1])
        : char.IsLowSurrogate(s[i]) && (i == 0 || !char.IsHighSurrogate(s[i - 1]));
}
