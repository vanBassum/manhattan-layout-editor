using System.Text.Json.Nodes;
using Manhattan.Domain.Designs;
using Manhattan.Domain.Library;
using Manhattan.Domain.Limits;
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
        var stored = await ReadFileAsync(5);

        var written = StoredDesign.Write(StoredDesign.Read(stored));

        Assert.True(JsonNode.DeepEquals(JsonNode.Parse(stored), JsonNode.Parse(written)), written);
    }

    [Fact]
    public async Task A_design_of_the_first_format_is_the_same_with_nothing_on_its_bench()
    {
        var first = JsonNode.Parse(await ReadFileAsync(1))!.AsObject();

        var written = JsonNode.Parse(StoredDesign.Write(StoredDesign.Read(first.ToJsonString())))!.AsObject();

        first["format"] = 5;
        WithoutLimits(first);
        first["library"]![0]!["behavior"] = "unknown";
        first["bench"] = JsonNode.Parse("""{ "sources": {}, "trimmers": {}, "temperature": 25, "models": {}, "sweep": null, "channels": null }""");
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

    [Fact]
    public async Task A_design_of_the_second_format_is_the_same_without_a_sweep()
    {
        var second = JsonNode.Parse(await ReadFileAsync(2))!.AsObject();

        var written = JsonNode.Parse(StoredDesign.Write(StoredDesign.Read(second.ToJsonString())))!.AsObject();

        second["format"] = 5;
        WithoutLimits(second);
        second["bench"]!["sweep"] = null;
        second["bench"]!["channels"] = null;
        Assert.True(JsonNode.DeepEquals(second, written), written.ToJsonString());
    }

    [Fact]
    public async Task In_the_third_format_the_channels_are_in_the_sweep_which_is_always_on()
    {
        var third = StoredDesign.Write(StoredDesign.Read(await ReadFileAsync(3)));

        var fourth = JsonNode.Parse(await ReadFileAsync(4))!.AsObject();
        fourth["format"] = 5;
        WithoutLimits(fourth);
        Assert.True(JsonNode.DeepEquals(fourth, JsonNode.Parse(third)), third);
    }

    [Fact]
    public async Task The_fifth_format_has_limits_and_which_parts_they_were_chosen_for()
    {
        var design = StoredDesign.Read(await ReadFileAsync(5));

        Assert.Equal(["BC546B", "Can"], design.LimitSets.Keys);
        Assert.Equal("Can", design.Parts["X1"].ChosenLimits);
        var power = design.LimitSets["BC546B"].Limits[1];
        Assert.Equal((0.625, new PowerCondition(25, ThermalReference.Ambient, 150)), (power.Max, power.At));
    }

    /// <summary>As a design of before there were any is written now.</summary>
    private static void WithoutLimits(JsonObject design)
    {
        design["limits"] = new JsonArray();
        foreach (var part in design["parts"]!.AsArray())
        {
            part!["limits"] = null;
        }
    }

    private static Task<string> ReadFileAsync(int format) => File.ReadAllTextAsync(
        Path.Combine(AppContext.BaseDirectory, "Projects", $"stored-design-{format}.json"), TestContext.Current.CancellationToken);
}
