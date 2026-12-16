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
        var stored = await ReadFileAsync(1);

        var written = StoredDesign.Write(StoredDesign.Read(stored));

        Assert.True(JsonNode.DeepEquals(JsonNode.Parse(stored), JsonNode.Parse(written)), written);
    }

    [Fact]
    public async Task The_next_format_can_be_read_already()
    {
        var design = StoredDesign.Read(await ReadFileAsync(2));

        Assert.Equal(Behavior.Resistor, design.Library["probe"].Behavior);
        Assert.Equal([new("V+", 12), new("V-", -12.5)], design.Bench.Sources);
        Assert.Equal(35.5, design.Bench.Trimmers["RV1"]);
        Assert.Equal(40, design.Bench.Temperature);
        var model = design.Bench.Models["bc546"];
        Assert.Equal(("BC546B", ModelKind.Npn, 2.39e-14, "Philips"), (model.Name, model.Kind, model.Parameters["IS"], model.Origin));
    }

    [Fact]
    public void A_built_in_component_of_the_first_format_gets_to_know_what_it_does()
    {
        var design = Design.Empty.AddPart(new("Q1", "npn-cbe")).AddPart(new("J1", "generic-2"));

        var read = StoredDesign.Read(StoredDesign.Write(design));

        Assert.Equal(Behavior.Npn, read.Parts["Q1"].Definition.Behavior);
        Assert.Equal(Behavior.Unknown, read.Parts["J1"].Definition.Behavior);
    }

    private static Task<string> ReadFileAsync(int format) => File.ReadAllTextAsync(
        Path.Combine(AppContext.BaseDirectory, "Projects", $"stored-design-{format}.json"), TestContext.Current.CancellationToken);
}
