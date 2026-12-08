using System.Reflection;
using System.Text.Json.Nodes;
using Manhattan.Domain;

namespace Manhattan.Golden;

/// <summary>
/// Marks the adapter of one TS function: <c>static JsonNode? F(JsonArray args)</c>, taking the decoded
/// arguments and returning the C# result (WP plan §3.3). One file per module in Adapters/.
/// </summary>
[AttributeUsage(AttributeTargets.Method)]
public sealed class GoldenFunctionAttribute(string name) : Attribute
{
    /// <summary>"module.function", as in the corpus.</summary>
    public string Name { get; } = name;
}

public enum GoldenOutcomeKind { Ok, Err, Crash, Missing }

/// <summary>
/// What running a case gave: a result, a <see cref="DomainException"/> (Err, the user's message), any other
/// exception (Crash, always a failure), or no adapter yet (Missing).
/// </summary>
public sealed record GoldenOutcome(GoldenOutcomeKind Kind, JsonNode? Value = null, string? Message = null);

/// <summary>Every adapter in this assembly, by function name.</summary>
public static class GoldenFunctions
{
    static readonly Dictionary<string, Func<JsonArray, JsonNode?>> Adapters = FindAdapters();

    public static bool IsPorted(string name) => Adapters.ContainsKey(name);

    public static IReadOnlyCollection<string> Names => Adapters.Keys;

    /// <summary>Runs a function on decoded arguments.</summary>
    public static GoldenOutcome Run(string name, JsonArray args) =>
        Adapters.TryGetValue(name, out var adapter) ? Run(adapter, args) : new GoldenOutcome(GoldenOutcomeKind.Missing);

    public static GoldenOutcome Run(Func<JsonArray, JsonNode?> adapter, JsonArray args)
    {
        try
        {
            return new GoldenOutcome(GoldenOutcomeKind.Ok, Value: adapter(args));
        }
        catch (DomainException e)
        {
            return new GoldenOutcome(GoldenOutcomeKind.Err, Message: e.Message);
        }
#pragma warning disable CA1031 // Any other exception is a result here: a crash the caller reports.
        catch (Exception e)
#pragma warning restore CA1031
        {
            return new GoldenOutcome(GoldenOutcomeKind.Crash, Message: $"{e.GetType().Name}: {e.Message}");
        }
    }

    /// <summary>Runs a case and says how its outcome differs from the TS one; null when they match.</summary>
    public static string? Check(Func<JsonArray, JsonNode?> adapter, GoldenCase golden, long maxUlps = 0)
    {
        var outcome = Run(adapter, (JsonArray)GoldenCodec.Decode(golden.Args)!);
        return (golden.Err, outcome.Kind) switch
        {
            (_, GoldenOutcomeKind.Crash) => $"crashed: {outcome.Message}",
            (null, GoldenOutcomeKind.Ok) => GoldenComparer.Difference(GoldenCodec.Decode(golden.Ok), outcome.Value, maxUlps),
            (null, _) => $"expected a result, got error \"{outcome.Message}\"",
            (_, GoldenOutcomeKind.Ok) => $"expected error \"{golden.Err}\", got {GoldenCodec.Encode(outcome.Value)?.ToJsonString() ?? "null"}",
            _ => string.Equals(golden.Err, outcome.Message, StringComparison.Ordinal) ? null : $"expected error \"{golden.Err}\", got \"{outcome.Message}\"",
        };
    }

    public static string? Check(string name, GoldenCase golden, long maxUlps = 0) =>
        Adapters.TryGetValue(name, out var adapter) ? Check(adapter, golden, maxUlps) : $"no adapter for {name}";

    static Dictionary<string, Func<JsonArray, JsonNode?>> FindAdapters()
    {
        var adapters = new Dictionary<string, Func<JsonArray, JsonNode?>>(StringComparer.Ordinal);
        var methods = typeof(GoldenFunctions).Assembly.GetTypes()
            .SelectMany(t => t.GetMethods(BindingFlags.Public | BindingFlags.NonPublic | BindingFlags.Static));
        foreach (var method in methods)
        {
            if (method.GetCustomAttribute<GoldenFunctionAttribute>() is not { } attribute) continue;
            var adapter = method.CreateDelegate<Func<JsonArray, JsonNode?>>();
            if (!adapters.TryAdd(attribute.Name, adapter))
                throw new InvalidOperationException($"Two adapters for {attribute.Name}");
        }
        return adapters;
    }
}
