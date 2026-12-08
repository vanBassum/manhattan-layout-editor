using System.Text;
using System.Text.Encodings.Web;
using System.Text.Json;
using System.Text.Json.Nodes;
using Manhattan.Domain.Documents;
using Manhattan.Golden;

// The C# side of fuzz-diff (WP plan §3.3): one JSON request per line on stdin, one answer per line on
// stdout, until stdin closes.
//   → {"id":1,"fn":"geometry.unionOutline","args":[…]}
//   ← {"id":1,"ok":…} | {"id":1,"err":"…"} | {"id":1,"crash":"<type>: <message>"} | {"id":1,"missing":true}

if (args.Length > 0)
{
    // verify-import comes with WP-IO.
    await Console.Error.WriteLineAsync($"unknown command \"{args[0]}\"");
    return 2;
}

// Unescaped, so that a message reads as the user sees it; still valid JSON for JSON.parse.
var writeOptions = new JsonSerializerOptions { Encoder = JavaScriptEncoder.UnsafeRelaxedJsonEscaping };
using var input = new StreamReader(Console.OpenStandardInput(), Encoding.UTF8);
using var output = new StreamWriter(Console.OpenStandardOutput(), new UTF8Encoding(false)) { AutoFlush = true, NewLine = "\n" };
while (await input.ReadLineAsync() is { } line)
{
    if (string.IsNullOrWhiteSpace(line)) continue;
    await output.WriteLineAsync(Answer(line).ToJsonString(writeOptions));
}
return 0;

static JsonObject Answer(string line)
{
    JsonNode? id = null;
    try
    {
        var request = CanonicalJson.ReadRaw(line) as JsonObject ?? throw new JsonException("a request must be an object");
        id = request["id"]?.DeepClone();
        var function = request["fn"]?.GetValue<string>() ?? throw new JsonException("a request needs fn");
        var arguments = GoldenCodec.Decode(request["args"]) as JsonArray ?? throw new JsonException("args must be an array");
        var outcome = GoldenFunctions.Run(function, arguments);
        return outcome.Kind switch
        {
            GoldenOutcomeKind.Ok => new JsonObject { ["id"] = id, ["ok"] = GoldenCodec.Encode(outcome.Value) },
            GoldenOutcomeKind.Err => new JsonObject { ["id"] = id, ["err"] = outcome.Message },
            GoldenOutcomeKind.Crash => new JsonObject { ["id"] = id, ["crash"] = outcome.Message },
            _ => new JsonObject { ["id"] = id, ["missing"] = true },
        };
    }
    catch (JsonException e)
    {
        return new JsonObject { ["id"] = id, ["crash"] = $"{nameof(JsonException)}: {e.Message}" };
    }
}
