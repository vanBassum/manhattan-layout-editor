using System.Text.Json.Nodes;
using Manhattan.Domain.Designs;
using Manhattan.Domain.Library;
using Manhattan.Domain.Simulation;
using Manhattan.Infrastructure.Projects;

namespace Manhattan.Api.Tests.Projects;

public sealed class StoredDesignTests
{
    /// <summary>
    /// The file is what is in the database of existing projects. When this fails the format changed: keep reading this one,
    /// and add a file for the new one.
    /// </summary>
    [Fact]
    public async Task A_stored_design_is_read_and_written_without_a_difference()
    {
        var stored = await ReadFileAsync(2);

        var written = StoredDesign.Write(StoredDesign.Read(stored));

        Assert.True(JsonNode.DeepEquals(JsonNode.Parse(stored), JsonNode.Parse(written)), written);
    }

    [Fact]
    public async Task A_design_of_the_first_format_is_the_same_with_nothing_on_its_bench()
    {
        var first = JsonNode.Parse(await ReadFileAsync(1))!.AsObject();

        var written = JsonNode.Parse(StoredDesign.Write(StoredDesign.Read(first.ToJsonString())))!.AsObject();

        first["format"] = 2;
        first["library"]![0]!["behavior"] = "unknown";
        first["bench"] = JsonNode.Parse("""{ "sources": {}, "trimmers": {}, "temperature": 25, "models": {} }""");
        Assert.True(JsonNode.DeepEquals(first, written), written.ToJsonString());
    }

    [Fact]
    public void A_built_in_component_of_the_first_format_gets_to_know_what_it_does()
    {
        var stored = JsonNode.Parse(StoredDesign.Write(Design.Empty.AddPart(new("Q1", "npn-cbe")).AddPart(new("J1", "generic-2"))))!;
        stored["format"] = 1;
        foreach (var definition in stored["library"]!.AsArray())
        {
            definition!.AsObject().Remove("behavior");
        }

        var read = StoredDesign.Read(stored.ToJsonString());

        Assert.Equal(Behavior.Npn, read.Parts["Q1"].Definition.Behavior);
        Assert.Equal(Behavior.Unknown, read.Parts["J1"].Definition.Behavior);
    }

    /// <summary>The version after this one writes it. Going back to this one has to stay possible then.</summary>
    [Fact]
    public async Task A_design_of_the_next_format_can_be_read()
    {
        var sweep = StoredDesign.Read(await ReadFileAsync(3)).Bench.Sweep!;

        Assert.Equal(new SweepAxis(new(SweepKind.Trimmer, "RV1"), 30, 90, 0.5m), sweep.X);
        Assert.Equal(new SweepAxis(new(SweepKind.Supply, "V+", "V-"), 9, 15, 1.5m), sweep.Traces);
        Assert.Equal([new SweepChannel("Ic(Q2)", IsAbsolute: true)], sweep.Channels);
    }

    private static Task<string> ReadFileAsync(int format) => File.ReadAllTextAsync(
        Path.Combine(AppContext.BaseDirectory, "Projects", $"stored-design-{format}.json"), TestContext.Current.CancellationToken);
}
