using System.Text.Json.Nodes;
using Manhattan.Domain.Documents;
using Manhattan.Golden;

namespace Manhattan.Domain.Tests.Golden;

public class GoldenCodecTests
{
    static JsonNode? Read(string json) => CanonicalJson.ReadRaw(json);

    [Fact]
    public void Special_numbers_are_decoded_and_encoded()
    {
        var decoded = GoldenCodec.Decode(Read("""[{"$n":"-0"},{"$n":"NaN"},{"$n":"Infinity"},{"$n":"-Infinity"},1.5]"""))!.AsArray();

        var numbers = decoded.Select(n => n!.GetValue<double>()).ToList();
        Assert.True(numbers[0] == 0 && double.IsNegative(numbers[0]));
        Assert.True(double.IsNaN(numbers[1]));
        Assert.Equal(double.PositiveInfinity, numbers[2]);
        Assert.Equal(double.NegativeInfinity, numbers[3]);
        Assert.Equal("""[{"$n":"-0"},{"$n":"NaN"},{"$n":"Infinity"},{"$n":"-Infinity"},1.5]""", GoldenCodec.Encode(decoded)!.ToJsonString());
    }

    [Fact]
    public void An_undefined_property_is_dropped_and_other_tags_stay()
    {
        var decoded = GoldenCodec.Decode(Read("""{"a":{"$u":1},"b":[{"$u":1}],"m":{"$map":[["k",1]]},"s":{"$set":[2]}}"""))!;

        Assert.False(decoded.AsObject().ContainsKey("a"));
        Assert.True(GoldenCodec.IsUndefined(decoded["b"]![0]));
        Assert.Equal("k", GoldenCodec.MapEntries(decoded["m"]).Single().Key!.GetValue<string>());
        Assert.Equal(2, GoldenCodec.SetItems(decoded["s"]).Single()!.GetValue<double>());
    }

    [Fact]
    public void A_fixture_is_loaded_from_the_fixtures_directory()
    {
        var directory = Directory.CreateTempSubdirectory().FullName;
        File.WriteAllText(Path.Combine(directory, "tiny.json"), """{"x":-0}""");

        var decoded = GoldenCodec.Decode(Read("""[{"$fixture":"tiny"}]"""), directory)!;

        Assert.True(double.IsNegative(decoded[0]!["x"]!.GetValue<double>()));
    }

    [Theory]
    [InlineData("0", "0", 0, true)]
    [InlineData("""{"$n":"-0"}""", "0", 0, false)]
    [InlineData("""{"$n":"NaN"}""", """{"$n":"NaN"}""", 0, true)]
    [InlineData("0.1", "0.10000000000000002", 0, false)]
    [InlineData("0.1", "0.10000000000000002", 1, true)]
    [InlineData("""{"a":1,"b":2}""", """{"b":2,"a":1}""", 0, true)]
    [InlineData("""{"a":1}""", """{"a":1,"b":2}""", 0, false)]
    [InlineData("[1,2]", "[2,1]", 0, false)]
    [InlineData("\"a\"", "\"A\"", 0, false)]
    [InlineData("null", "0", 0, false)]
    public void Results_are_compared_on_bits_order_and_key_sets(string expected, string actual, long maxUlps, bool equal)
    {
        var difference = GoldenComparer.Difference(GoldenCodec.Decode(Read(expected)), GoldenCodec.Decode(Read(actual)), maxUlps);

        Assert.Equal(equal, difference is null);
    }

    [Fact]
    public void The_corpus_lists_the_manifest_functions_with_their_cases_and_tolerances()
    {
        var root = Directory.CreateTempSubdirectory().FullName;
        File.WriteAllText(Path.Combine(root, "manifest.json"),
            """{"modules":{"geometry":{"file":"src/model/geometry.ts","functions":{"rotatePoint":{"status":"port","cases":2},"draw":{"status":"client","cases":0}}}}}""");
        Directory.CreateDirectory(Path.Combine(root, "geometry"));
        File.WriteAllText(Path.Combine(root, "geometry", "rotatePoint.jsonl"), """{"id":"geometry.rotatePoint#0001","args":[],"ok":1}""" + "\n");
        File.WriteAllText(Path.Combine(root, "geometry", "rotatePoint.fuzz.jsonl"), """{"id":"geometry.rotatePoint#f001","args":[],"err":"no"}""" + "\n");
        File.WriteAllText(Path.Combine(root, "geometry", "tolerances.json"), """{"geometry.rotatePoint":{"maxUlps":2}}""");

        var functions = GoldenCorpus.Functions(root);
        var rotate = functions.Single(f => f.Name == "geometry.rotatePoint");

        Assert.Equal(["port", "client"], functions.Select(f => f.Status));
        Assert.Equal(["geometry.rotatePoint#0001", "geometry.rotatePoint#f001"], GoldenCorpus.CaseLines(rotate, root).Select(l => GoldenCase.Parse(l).Id));
        Assert.Equal(2, GoldenCorpus.MaxUlps(rotate, root));
    }

    [Fact]
    public void A_function_without_an_adapter_is_missing()
    {
        Assert.Equal(GoldenOutcomeKind.Missing, GoldenFunctions.Run("geometry.noSuchFunction", []).Kind);
    }

    [Fact]
    public void A_domain_error_is_an_err_and_any_other_exception_a_crash()
    {
        Assert.Equal(new GoldenOutcome(GoldenOutcomeKind.Err, Message: "bad"), GoldenFunctions.Run(_ => throw new DomainException("bad"), []));
        Assert.Equal(GoldenOutcomeKind.Crash, GoldenFunctions.Run(_ => throw new InvalidOperationException("oops"), []).Kind);
    }
}
