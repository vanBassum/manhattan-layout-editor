using System.Diagnostics;
using System.Globalization;
using System.Text;
using System.Text.Json.Nodes;
using Manhattan.Domain.Numerics;
using Manhattan.Golden;

namespace Manhattan.Domain.Tests.Numerics;

/// <summary>
/// The Numerics ports against Node (main plan §11.2 #1, #3, #5, #7, #11, #13): the committed edge-case
/// tables in Tables/ and a stream of random cases from make-tables.mjs, compared on bits.
/// </summary>
public class NumericsTests(ITestOutputHelper output)
{
    static readonly Dictionary<string, Func<JsonArray, JsonNode?>> Ports = new(StringComparer.Ordinal)
    {
        ["Math.round"] = args => JsonValue.Create(JsMath.Round(Number(args[0]))),
        ["String"] = args => JsonValue.Create(JsNumber.ToString(Number(args[0]))),
        ["Number"] = args => JsonValue.Create(JsNumber.ToNumber(Text(args[0]))),
        ["parseFloat"] = args => JsonValue.Create(JsNumber.ParseFloat(Text(args[0]))),
        ["Math.hypot"] = args => JsonValue.Create(JsMath.Hypot([.. args.Select(Number)])),
        ["Intl.Collator"] = args => JsonValue.Create(Math.Sign(NaturalOrder.Compare(Text(args[0]), Text(args[1])))),
        ["toLowerCase"] = args => JsonValue.Create(Text(args[0]).ToLowerInvariant()),
    };

    /// <summary>
    /// Cases where .NET differs from Node on purpose or by its ICU data. Each must still differ, so a
    /// difference that goes away is noticed and taken off this list.
    /// </summary>
    static readonly Dictionary<string, string> KnownDifferences = new(StringComparer.Ordinal)
    {
        // JS lowercases U+0130 to "i" plus U+0307 (two code units); ToLowerInvariant gives one character.
        ["toLowerCase#0008"] = "dotted capital I",
        ["toLowerCase#0009"] = "dotted capital I",
        // JS lowercases a capital sigma at the end of a word to final sigma (U+03C2); ToLowerInvariant never does.
        ["toLowerCase#0011"] = "final sigma",
        ["toLowerCase#0012"] = "final sigma",
    };

    /// <summary>The same classes in random input: the case is skipped when its input contains one of these.</summary>
    static readonly Dictionary<string, Func<JsonArray, bool>> KnownDifferenceInputs = new(StringComparer.Ordinal)
    {
        ["toLowerCase"] = args => Text(args[0]).AsSpan().IndexOfAny(DottedCapitalI, CapitalSigma) >= 0,
    };

    const char DottedCapitalI = (char)0x130;
    const char CapitalSigma = (char)0x3a3;

    static string TablesDirectory => Path.Combine(AppContext.BaseDirectory, "Numerics", "Tables");

    public static IEnumerable<TheoryDataRow<string, string>> TableCases() =>
        Ports.Keys.SelectMany(function =>
            File.ReadLines(Path.Combine(TablesDirectory, function + ".jsonl"))
                .Where(line => line.Length > 0)
                .Select(line => new TheoryDataRow<string, string>(function, line) { TestDisplayName = GoldenCase.Parse(line).Id }));

    [Theory]
    [MemberData(nameof(TableCases))]
    public void Matches_the_node_table(string function, string line)
    {
        var golden = GoldenCase.Parse(line);
        var difference = GoldenFunctions.Check(Ports[function], golden);
        if (KnownDifferences.TryGetValue(golden.Id, out var reason))
            Assert.True(difference is not null, $"{golden.Id} ({reason}) now matches Node: take it off the known differences");
        else
            Assert.Null(difference);
    }

    public static TheoryData<string> Functions() => [.. Ports.Keys];

    /// <summary>MANHATTAN_RANDOM_CASES random cases per function (default 1,000,000), with a fixed seed.</summary>
    [Theory]
    [MemberData(nameof(Functions))]
    public void Matches_node_on_random_cases(string function)
    {
        var count = int.Parse(Environment.GetEnvironmentVariable("MANHATTAN_RANDOM_CASES") ?? "1000000", CultureInfo.InvariantCulture);
        var script = Path.Combine(AppContext.BaseDirectory, "Numerics", "make-tables.mjs");
        var start = new ProcessStartInfo("node")
        {
            ArgumentList = { script, "--random", count.ToString(CultureInfo.InvariantCulture), "--seed", "20261208", "--fn", function },
            RedirectStandardOutput = true,
            StandardOutputEncoding = new UTF8Encoding(false),
        };
        using var node = Process.Start(start) ?? throw new InvalidOperationException("node did not start");

        KnownDifferenceInputs.TryGetValue(function, out var isKnownDifference);
        var checkedCases = 0;
        var skipped = 0;
        var failures = 0;
        var examples = new List<string>();
        while (node.StandardOutput.ReadLine() is { } line)
        {
            var golden = GoldenCase.Parse(line);
            if (isKnownDifference?.Invoke(golden.Args) == true)
            {
                skipped++;
                continue;
            }
            checkedCases++;
            if (GoldenFunctions.Check(Ports[function], golden) is not { } difference) continue;
            failures++;
            if (examples.Count < 20) examples.Add($"{line}\n    {difference}");
        }
        node.WaitForExit();

        Assert.Equal(0, node.ExitCode);
        Assert.Equal(count, checkedCases + skipped);
        output.WriteLine($"{function}: {checkedCases} cases checked, {skipped} skipped as known differences");
        Assert.True(failures == 0, $"{failures} of {checkedCases} differ from Node:\n{string.Join("\n", examples)}");
    }

    static double Number(JsonNode? node) => GoldenCodec.ToDouble(node!.AsValue());

    static string Text(JsonNode? node) => node!.GetValue<string>();
}
