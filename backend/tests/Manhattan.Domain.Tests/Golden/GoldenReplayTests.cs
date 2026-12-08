using Manhattan.Golden;

namespace Manhattan.Domain.Tests.Golden;

/// <summary>
/// Every case of every function with status port in tests/golden/manifest.json, run through its adapter
/// (WP plan §3.3). Filter on a module with <c>--filter Module=geometry</c> (or <c>-trait Module=geometry</c>).
/// A function without an adapter is skipped as "niet geporteerd", unless its module is in GOLDEN_REQUIRE.
/// </summary>
public class GoldenReplayTests(ITestOutputHelper output)
{
    static readonly HashSet<string> RequiredModules =
        (Environment.GetEnvironmentVariable("GOLDEN_REQUIRE") ?? "")
            .Split(',', StringSplitOptions.RemoveEmptyEntries | StringSplitOptions.TrimEntries)
            .ToHashSet(StringComparer.Ordinal);

    static IEnumerable<GoldenFunctionEntry> PortedInTs => GoldenCorpus.Functions().Where(f => f.Status == "port");

    public static IEnumerable<TheoryDataRow<string, string>> Cases()
    {
        // A theory without data fails in xUnit v3, and until WP-G lands there is no corpus.
        if (!PortedInTs.Any())
        {
            yield return new TheoryDataRow<string, string>("", "") { TestDisplayName = "corpus leeg", Skip = $"geen manifest in {GoldenCorpus.Root}" };
            yield break;
        }
        foreach (var function in PortedInTs)
        {
            if (!GoldenFunctions.IsPorted(function.Name))
            {
                yield return new TheoryDataRow<string, string>(function.Name, "")
                {
                    TestDisplayName = $"{function.Name} (niet geporteerd)",
                    Skip = RequiredModules.Contains(function.Module) ? null : "niet geporteerd",
                    Traits = { ["Module"] = [function.Module] },
                };
                continue;
            }
            foreach (var line in GoldenCorpus.CaseLines(function))
            {
                yield return new TheoryDataRow<string, string>(function.Name, line)
                {
                    TestDisplayName = GoldenCase.Parse(line).Id,
                    Traits = { ["Module"] = [function.Module] },
                };
            }
        }
    }

    [Theory]
    [MemberData(nameof(Cases))]
    public void Matches_the_typescript_baseline(string function, string line)
    {
        Assert.True(GoldenFunctions.IsPorted(function), $"{function} is required (GOLDEN_REQUIRE) but has no adapter");

        var entry = PortedInTs.Single(f => f.Name == function);
        Assert.Null(GoldenFunctions.Check(function, GoldenCase.Parse(line), GoldenCorpus.MaxUlps(entry)));
    }

    [Fact]
    public void Reports_how_many_functions_are_ported()
    {
        var functions = PortedInTs.ToList();
        var ported = functions.Count(f => GoldenFunctions.IsPorted(f.Name));
        output.WriteLine($"geporteerd {ported}/{functions.Count} (corpus: {GoldenCorpus.Root})");

        var unknown = GoldenFunctions.Names.Except(functions.Select(f => f.Name), StringComparer.Ordinal).ToList();
        Assert.True(unknown.Count == 0 || functions.Count == 0, $"adapters for functions not in the manifest: {string.Join(", ", unknown)}");
    }
}
