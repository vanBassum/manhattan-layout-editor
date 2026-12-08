using System.Text.Json;
using System.Text.Json.Nodes;
using Manhattan.Domain.Documents;

namespace Manhattan.Golden;

/// <summary>One line of a corpus file: the arguments, still encoded, and the TS outcome.</summary>
/// <param name="Ok">The encoded result; meaningful only when <paramref name="Err"/> is null.</param>
/// <param name="Err">The TS Error.message, when the call threw.</param>
public sealed record GoldenCase(string Id, string? Src, JsonArray Args, JsonNode? Ok, string? Err)
{
    public static GoldenCase Parse(string line)
    {
        var obj = CanonicalJson.ReadRaw(line) as JsonObject ?? throw new JsonException("a golden case must be an object");
        var id = obj["id"]?.GetValue<string>() ?? throw new JsonException("a golden case needs an id");
        var args = obj["args"] as JsonArray ?? throw new JsonException($"{id}: args must be an array");
        var err = obj["err"]?.GetValue<string>();
        if (err is null && !obj.ContainsKey("ok")) throw new JsonException($"{id}: needs ok or err");
        return new GoldenCase(id, obj["src"]?.GetValue<string>(), args, obj["ok"], err);
    }
}

/// <summary>A function in the manifest, as "module.function", with the TS status (port, client or vervalt).</summary>
public sealed record GoldenFunctionEntry(string Module, string Function, string Status)
{
    public string Name => $"{Module}.{Function}";
}

/// <summary>
/// backend/tests/golden (WP plan §3.2): manifest.json, and per module &lt;function&gt;.jsonl with the
/// baseline plus &lt;function&gt;.fuzz.jsonl with the cases fuzz-diff found.
/// </summary>
public static class GoldenCorpus
{
    /// <summary>GOLDEN_DIR, or tests/golden next to Manhattan.slnx.</summary>
    public static string Root =>
        Environment.GetEnvironmentVariable("GOLDEN_DIR") is { Length: > 0 } dir
            ? dir
            : Path.Combine(BackendDirectory, "tests", "golden");

    public static string FixturesDirectory => Path.Combine(Path.GetDirectoryName(Path.GetFullPath(Root))!, "fixtures", "projects");

    static string BackendDirectory
    {
        get
        {
            for (var dir = new DirectoryInfo(AppContext.BaseDirectory); dir is not null; dir = dir.Parent)
                if (File.Exists(Path.Combine(dir.FullName, "Manhattan.slnx"))) return dir.FullName;
            throw new DirectoryNotFoundException("Manhattan.slnx not found above " + AppContext.BaseDirectory);
        }
    }

    /// <summary>
    /// The functions in manifest.json: {"modules":{"&lt;module&gt;":{"functions":{"&lt;function&gt;":{"status":…}}}}}.
    /// No manifest yet means no functions.
    /// </summary>
    public static IReadOnlyList<GoldenFunctionEntry> Functions(string? root = null)
    {
        var path = Path.Combine(root ?? Root, "manifest.json");
        if (!File.Exists(path)) return [];
        var manifest = CanonicalJson.ReadRaw(File.ReadAllText(path)) as JsonObject;
        var entries = new List<GoldenFunctionEntry>();
        foreach (var (module, moduleNode) in manifest?["modules"] as JsonObject ?? [])
            foreach (var (function, functionNode) in moduleNode?["functions"] as JsonObject ?? [])
                entries.Add(new GoldenFunctionEntry(module, function, functionNode?["status"]?.GetValue<string>() ?? "port"));
        return entries;
    }

    /// <summary>The baseline cases of a function, then the fuzz cases.</summary>
    public static IEnumerable<string> CaseLines(GoldenFunctionEntry function, string? root = null)
    {
        var directory = Path.Combine(root ?? Root, function.Module);
        foreach (var file in new[] { $"{function.Function}.jsonl", $"{function.Function}.fuzz.jsonl" })
        {
            var path = Path.Combine(directory, file);
            if (!File.Exists(path)) continue;
            foreach (var line in File.ReadLines(path))
                if (!string.IsNullOrWhiteSpace(line)) yield return line;
        }
    }

    /// <summary>
    /// The allowed ulp distance per function from &lt;module&gt;/tolerances.json:
    /// {"&lt;module&gt;.&lt;function&gt;":{"maxUlps":2}}. Zero (bit-equal) when not listed.
    /// </summary>
    public static long MaxUlps(GoldenFunctionEntry function, string? root = null)
    {
        var path = Path.Combine(root ?? Root, function.Module, "tolerances.json");
        if (!File.Exists(path)) return 0;
        var tolerances = CanonicalJson.ReadRaw(File.ReadAllText(path));
        return (long)(tolerances?[function.Name]?["maxUlps"]?.GetValue<double>() ?? 0);
    }
}
