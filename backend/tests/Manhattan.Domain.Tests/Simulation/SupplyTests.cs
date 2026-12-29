using Manhattan.Domain.Designs;
using Manhattan.Domain.Simulation;

namespace Manhattan.Domain.Tests.Simulation;

/// <summary>Supplies on the bench: instruments that drive the circuit between two terminals, without ground.</summary>
public sealed class SupplyTests
{
    private static readonly SpiceModel Npn = SpiceModel.Parse(".model X NPN(IS=1f)", "Test");

    /// <summary>A transistor with only its three pins on nets C, B and E, as on a curve tracer.</summary>
    private static readonly Design Transistor = Design.Empty
        .AddPart(new("Q1", "npn-cbe") { Value = "X", Nets = new Dictionary<string, string> { ["1"] = "C", ["2"] = "B", ["3"] = "E" } })
        .SetModel("X", Npn);

    private static readonly Supply Voltage = new("V1", SupplyKind.Voltage, 5, "C", "E");

    private static readonly Supply Current = new("I1", SupplyKind.Current, 10e-6, "B", "E");

    private static List<string> Gaps(Design design) => [.. new Circuit(design).Gaps.Select(gap => $"{gap.Kind} {gap.Subject}: {gap.Message}")];

    [Fact]
    public void Without_ground_the_first_voltage_supply_is_the_reference()
    {
        var design = Transistor.SetSupply(Current).SetSupply(Voltage);
        var circuit = new Circuit(design);

        Assert.Empty(circuit.Gaps);
        Assert.Equal("E", circuit.Reference);
        Assert.Equal([Current, Voltage], circuit.Supplies.OrderBy(supply => supply.Name));
    }

    [Fact]
    public void A_current_supply_alone_is_a_reference_too()
    {
        var circuit = new Circuit(Transistor.SetSupply(Current with { Positive = "C" }).SetSupply(Current with { Name = "I2" }));

        Assert.Equal("E", circuit.Reference);
        Assert.Empty(circuit.Gaps);
    }

    [Fact]
    public void Ground_stays_the_reference_when_a_part_is_on_it()
    {
        var design = Transistor.AddPart(new("R1", "resistor") { Value = "1k", Nets = new Dictionary<string, string> { ["1"] = "E", ["2"] = "GND" } })
            .SetSupply(Voltage).SetSupply(Current);

        Assert.Equal(Circuit.Ground, new Circuit(design).Reference);
        Assert.Empty(Gaps(design));
    }

    [Fact]
    public void Without_ground_or_a_supply_there_is_nothing_to_measure_from()
    {
        Assert.Contains("Nothing is connected to ground", Gaps(Transistor)[0], StringComparison.Ordinal);
    }

    [Fact]
    public void A_net_that_no_supply_reaches_is_missing()
    {
        // R2 is on nets of its own, and no supply is on them.
        var design = Transistor.AddPart(new("R2", "resistor") { Value = "1k", Nets = new Dictionary<string, string> { ["1"] = "X", ["2"] = "Y" } })
            .SetSupply(Voltage).SetSupply(Current);

        Assert.Contains("No direct current can reach X", Assert.Single(Gaps(design)), StringComparison.Ordinal);
    }

    [Fact]
    public void A_supply_needs_two_terminals_that_are_there()
    {
        Assert.Throws<DomainException>(() => Transistor.SetSupply(Voltage with { Negative = "C" }));
        Assert.Throws<DomainException>(() => Transistor.SetSupply(Voltage with { Positive = "X" }));
        Assert.Throws<DomainException>(() => Transistor.SetSupply(Voltage with { Name = "Q1" }));
        Assert.Throws<DomainException>(() => Transistor.SetSupply(Voltage with { Value = double.NaN }));
        Assert.Throws<DomainException>(() => Transistor.RemoveSupply("V1"));
    }

    [Fact]
    public void A_supply_is_changed_and_taken_away_by_its_name()
    {
        var design = Transistor.SetSupply(Voltage).SetSupply(Voltage with { Value = 12 });

        Assert.Equal(12, Assert.Single(design.Bench.Supplies).Value.Value);
        Assert.Empty(design.RemoveSupply("V1").Bench.Supplies);
    }

    [Fact]
    public void Several_supplies_of_one_kind_can_share_a_terminal()
    {
        var design = Transistor.SetSupply(Voltage).SetSupply(Voltage with { Name = "V2", Positive = "B", Value = 0.7 });

        Assert.Equal(2, design.Bench.Supplies.Count);
        Assert.Empty(Gaps(design));
    }

    [Fact]
    public void A_meter_needs_two_terminals_and_a_name_of_its_own()
    {
        var design = Transistor.SetSupply(Voltage).SetMeter(new("M1", "B", "E"));

        Assert.Equal(new Meter("M1", "B", "E"), Assert.Single(new Circuit(design).Meters));
        Assert.Empty(Gaps(design));
        Assert.Throws<DomainException>(() => design.SetMeter(new("M2", "B", "B")));
        Assert.Throws<DomainException>(() => design.SetMeter(new("M2", "B", "X")));
        Assert.Throws<DomainException>(() => design.SetMeter(new("V1", "B", "E")));
        Assert.Throws<DomainException>(() => design.SetSupply(Voltage with { Name = "M1" }));
        Assert.Empty(design.RemoveMeter("M1").Bench.Meters);
    }

    [Fact]
    public void An_instrument_is_renamed_to_a_name_that_nothing_else_has()
    {
        var design = Transistor.SetSupply(Voltage).SetMeter(new("M1", "B", "E"));

        var renamed = design.RenameInstrument("V1", "VCE").RenameInstrument("M1", "VBE");

        Assert.Equal(Voltage with { Name = "VCE" }, Assert.Single(renamed.Bench.Supplies).Value);
        Assert.Equal(new Meter("VBE", "B", "E"), Assert.Single(renamed.Bench.Meters).Value);
        Assert.Throws<DomainException>(() => design.RenameInstrument("V1", "M1"));
        Assert.Throws<DomainException>(() => design.RenameInstrument("V1", "Q1"));
        Assert.Throws<DomainException>(() => design.RenameInstrument("V1", " "));
        Assert.Throws<DomainException>(() => design.RenameInstrument("X9", "X10"));
    }

    [Fact]
    public void A_part_does_not_take_the_name_of_an_instrument()
    {
        var design = Transistor.SetSupply(Voltage);

        Assert.Throws<DomainException>(() => design.AddPart(new("V1", "resistor") { Value = "1k" }));
        Assert.Throws<DomainException>(() => design.AddPart(new("v1", "resistor") { Value = "1k" }));
        Assert.Throws<DomainException>(() => design.RenamePart("Q1", "V1"));
    }

    [Fact]
    public void A_formula_follows_a_renamed_instrument_and_is_measured_as_its_number()
    {
        var design = Transistor.SetSupply(Voltage)
            .SetSupply(new("V2", SupplyKind.Voltage, 1, "B", "E", Formula: "V1.Voltage / 10"))
            .SetEnvironment(new(25, "V1.Voltage / 1 V * 8 °C"));

        var renamed = design.RenameInstrument("V1", "VCE").Bench;

        Assert.Equal("VCE.Voltage / 10", renamed.Supplies["V2"].Formula);
        Assert.Equal("VCE.Voltage / 1 V * 8 °C", renamed.Environment!.Formula);
        var circuit = new Circuit(design);
        Assert.Empty(circuit.Gaps);
        Assert.Equal(0.5, circuit.Supplies.Single(supply => supply.Name == "V2").Value);
        Assert.Equal(40, circuit.Temperature);
        Assert.Throws<DomainException>(() => design.SetEnvironment(new(25, new string('1', 201))));
    }

    [Fact]
    public void A_sweeper_has_a_name_of_its_own_and_a_range()
    {
        var sweeper = new Sweeper("S1", 0, 5, Points: 11, IsLog: false);
        var design = Transistor.SetSupply(Voltage).SetMeter(new("M1", "B", "E"))
            .SetPlotter(new("P1", "", "", IsLogX: false, IsLogY: false)).SetSweeper(sweeper);

        Assert.Equal(sweeper, Assert.Single(design.Bench.Sweepers).Value);
        foreach (var taken in new[] { "V1", "M1", "P1", "Q1" })
        {
            Assert.Throws<DomainException>(() => design.SetSweeper(sweeper with { Name = taken }));
        }

        Assert.Throws<DomainException>(() => design.SetSupply(Voltage with { Name = "S1" }));
        Assert.Throws<DomainException>(() => design.SetMeter(new("S1", "B", "E")));
        Assert.Throws<DomainException>(() => design.SetPlotter(new("S1", "", "", IsLogX: false, IsLogY: false)));
        Assert.Throws<DomainException>(() => design.RenameInstrument("V1", "S1"));
        Assert.Throws<DomainException>(() => design.SetSweeper(sweeper with { Points = 1 }));
        Assert.Throws<DomainException>(() => design.SetSweeper(sweeper with { End = double.NaN }));
        Assert.Empty(design.RemoveSweeper("S1").Bench.Sweepers);
        Assert.Throws<DomainException>(() => design.RemoveSweeper("S2"));
    }

    [Fact]
    public void A_formula_goes_on_naming_a_sweeper_that_is_renamed()
    {
        var design = Transistor.SetSupply(Voltage with { Formula = "S1.Value / 10" })
            .SetSweeper(new("S1", 0, 5, Points: 11, IsLog: false, EndFormula: "S1.Start + V2.Voltage", PointsFormula: "S1.End"));

        var renamed = design.RenameInstrument("S1", "IC");

        var sweeper = Assert.Single(renamed.Bench.Sweepers).Value;
        Assert.Equal(("IC", "IC.Start + V2.Voltage", "IC.End"), (sweeper.Name, sweeper.EndFormula, sweeper.PointsFormula));
        Assert.Equal("IC.Value / 10", renamed.Bench.Supplies["V1"].Formula);
    }

    [Fact]
    public void There_is_one_sweeper_at_most()
    {
        var sweeper = new Sweeper("S1", 0, 5, Points: 11, IsLog: false);
        var design = Transistor.SetSweeper(sweeper);

        Assert.Throws<DomainException>(() => design.SetSweeper(sweeper with { Name = "S2" }));
        Assert.Equal(3, design.SetSweeper(sweeper with { End = 3 }).Bench.Sweepers["S1"].End);
        Assert.Equal("S2", Assert.Single(design.RemoveSweeper("S1").SetSweeper(sweeper with { Name = "S2" }).Bench.Sweepers).Key);
    }

    [Fact]
    public void A_plotter_has_a_name_of_its_own()
    {
        var plotter = new Plotter("P1", "V1.Current", "", IsLogX: true, IsLogY: false);
        var design = Transistor.SetSupply(Voltage).SetMeter(new("M1", "B", "E")).SetPlotter(plotter);

        Assert.Equal(plotter, Assert.Single(design.Bench.Plotters).Value);
        Assert.Throws<DomainException>(() => design.SetPlotter(plotter with { Name = "V1" }));
        Assert.Throws<DomainException>(() => design.SetPlotter(plotter with { Name = "M1" }));
        Assert.Throws<DomainException>(() => design.SetPlotter(plotter with { Name = "Q1" }));
        Assert.Throws<DomainException>(() => design.SetSupply(Voltage with { Name = "P1" }));
        Assert.Throws<DomainException>(() => design.SetMeter(new("P1", "B", "E")));
        Assert.Throws<DomainException>(() => design.RenameInstrument("V1", "P1"));
        Assert.Empty(design.RemovePlotter("P1").Bench.Plotters);
        Assert.Throws<DomainException>(() => design.RemovePlotter("P2"));
    }

    [Fact]
    public void A_plotter_goes_on_reading_an_instrument_that_is_renamed()
    {
        var design = Transistor.SetSupply(Voltage).SetSupply(Voltage with { Name = "V11" })
            .SetPlotter(new("P1", "V1.Voltage", "V11.Current / V1.Current", IsLogX: false, IsLogY: false, Series: "V1.Voltage"));

        var renamed = design.RenameInstrument("V1", "V$1").RenameInstrument("P1", "hFE");

        Assert.Equal(
            new Plotter("hFE", "V$1.Voltage", "V11.Current / V$1.Current", IsLogX: false, IsLogY: false, Series: "V$1.Voltage"),
            Assert.Single(renamed.Bench.Plotters).Value);
    }
}
