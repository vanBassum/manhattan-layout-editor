using Manhattan.Domain.Designs;
using Manhattan.Domain.Schematics;
using Manhattan.Domain.Simulation;

namespace Manhattan.Domain.Tests.Simulation;

public sealed class BenchTests
{
    private static readonly Design WithTrimmer = Design.Empty
        .AddPart(new("RV1", "trimmer") { Value = "10k" })
        .SetLabels([new NetLabel(new(0, 0), "V+"), new NetLabel(new(5, 5), "GND")]);

    [Fact]
    public void A_trimmer_keeps_its_position_under_another_name_and_loses_it_when_it_goes()
    {
        var design = WithTrimmer.SetTrimmer("RV1", 80).RenamePart("RV1", "RV2");

        Assert.Equal([new("RV2", 80)], design.Bench.Trimmers);
        Assert.Empty(design.RemoveParts(["RV2"]).Bench.Trimmers);
        Assert.Empty(design.AssignDefinition(["RV2"], "generic-3").Bench.Trimmers);
    }

    [Fact]
    public void What_is_along_x_keeps_its_part_under_another_name()
    {
        var design = WithTrimmer.SetXAxis(new("I(RV1.1-2)", IsAbsolute: true)).RenamePart("RV1", "RV2");

        Assert.Equal(new Channel("I(RV2.1-2)", IsAbsolute: true), design.Bench.X);
        Assert.Null(design.SetXAxis(null).Bench.X);
        Assert.Throws<DomainException>(() => design.SetXAxis(new(" ")));
    }

    [Fact]
    public void A_model_is_for_a_value_whatever_its_case()
    {
        var model = SpiceModel.Parse(".model X NPN(IS=1f)", "Test");
        var design = WithTrimmer.SetModel("bc546", model).SetModel("BC546", model);

        Assert.Equal(["BC546"], design.Bench.Models.Keys);
        Assert.Empty(design.SetModel("Bc546", null).Bench.Models);
    }

    [Fact]
    public void The_temperature_is_that_of_the_environment_and_25_degrees_without_one()
    {
        Assert.Null(WithTrimmer.Bench.Environment);
        Assert.Equal(25, WithTrimmer.Bench.Temperature);

        var warm = WithTrimmer.SetTemperature(60);

        Assert.Equal(60, new Circuit(warm).Temperature);
        Assert.Equal(25, new Circuit(warm.SetTemperature(null)).Temperature);
    }

    [Fact]
    public void Refuses_what_cannot_be_set()
    {
        Refused("V- ", design => design.SetSource("V-", -12));
        Refused("is ground", design => design.SetSource("GND", 0));
        Refused("needs a voltage", design => design.SetSource("V+", double.NaN));
        Refused("There is no source on V+", design => design.SetSource("V+", null));
        Refused("from 0 to 100%, not 101%", design => design.SetTrimmer("RV1", 101));
        Refused("no trimmer", design => design.AddPart(new("R1", "resistor")).SetTrimmer("R1", 50));
        Refused("from -55 to 175", design => design.SetTemperature(200));
        Refused("no model for", design => design.SetModel("BC546", null));
    }

    private static void Refused(string reason, Func<Design, Design> change) => Assert.Contains(
        reason.Trim(), Assert.Throws<DomainException>(() => change(WithTrimmer)).Message, StringComparison.Ordinal);
}
