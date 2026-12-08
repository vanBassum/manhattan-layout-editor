using System.Text.Json;
using System.Text.Json.Nodes;

namespace Manhattan.Golden;

/// <summary>
/// Compares a decoded TS result with a C# result (WP plan §3.2): arrays in order, objects as key sets,
/// numbers on their bits (so -0 differs from 0) unless a tolerance allows some ulps, strings ordinal.
/// </summary>
public static class GoldenComparer
{
    /// <summary>Where the two differ first, as a path with both values; null when they are equal.</summary>
    public static string? Difference(JsonNode? expected, JsonNode? actual, long maxUlps = 0) => Difference(expected, actual, maxUlps, "$");

    static string? Difference(JsonNode? expected, JsonNode? actual, long maxUlps, string path)
    {
        switch (expected, actual)
        {
            case (null, null):
                return null;
            case (JsonObject e, JsonObject a):
                var missing = e.Select(p => p.Key).Where(k => !a.ContainsKey(k)).ToList();
                var extra = a.Select(p => p.Key).Where(k => !e.ContainsKey(k)).ToList();
                if (missing.Count > 0 || extra.Count > 0)
                    return $"{path}: keys differ; missing [{string.Join(", ", missing)}], extra [{string.Join(", ", extra)}]";
                foreach (var (key, value) in e)
                    if (Difference(value, a[key], maxUlps, $"{path}.{key}") is { } inner) return inner;
                return null;
            case (JsonArray e, JsonArray a):
                if (e.Count != a.Count) return $"{path}: expected {e.Count} items, got {a.Count}";
                for (var i = 0; i < e.Count; i++)
                    if (Difference(e[i], a[i], maxUlps, $"{path}[{i}]") is { } inner) return inner;
                return null;
            case (JsonValue e, JsonValue a) when e.GetValueKind() == JsonValueKind.Number && a.GetValueKind() == JsonValueKind.Number:
                var x = GoldenCodec.ToDouble(e);
                var y = GoldenCodec.ToDouble(a);
                return UlpDistance(x, y) <= maxUlps ? null : $"{path}: expected {Describe(x)}, got {Describe(y)}";
            case (JsonValue e, JsonValue a) when e.GetValueKind() == a.GetValueKind():
                return e.GetValueKind() != JsonValueKind.String || string.Equals(e.GetValue<string>(), a.GetValue<string>(), StringComparison.Ordinal)
                    ? null
                    : $"{path}: expected {e.ToJsonString()}, got {a.ToJsonString()}";
            default:
                return $"{path}: expected {expected?.ToJsonString() ?? "null"}, got {actual?.ToJsonString() ?? "null"}";
        }
    }

    /// <summary>How many doubles lie between x and y; 0 for the same bits, long.MaxValue when not comparable.</summary>
    public static long UlpDistance(double x, double y)
    {
        var a = BitConverter.DoubleToInt64Bits(x);
        var b = BitConverter.DoubleToInt64Bits(y);
        if (a == b) return 0;
        // JS has one NaN; .NET arithmetic may make one with another sign or payload.
        if (double.IsNaN(x) && double.IsNaN(y)) return 0;
        if (double.IsNaN(x) || double.IsNaN(y) || double.IsInfinity(x) || double.IsInfinity(y)) return long.MaxValue;
        // Different signs: only a distance across zero, never equal (so -0 and 0 stay apart at maxUlps 0).
        if (a < 0 != b < 0) return (a & long.MaxValue) + (b & long.MaxValue) + 1;
        return Math.Abs(a - b);
    }

    static string Describe(double x) => BitConverter.DoubleToInt64Bits(x) == BitConverter.DoubleToInt64Bits(-0.0) ? "-0" : x.ToString("R", System.Globalization.CultureInfo.InvariantCulture);
}
