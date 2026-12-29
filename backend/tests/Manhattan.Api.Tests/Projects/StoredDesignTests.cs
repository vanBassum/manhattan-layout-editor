using System.Text.Json.Nodes;
using Manhattan.Domain.Designs;
using Manhattan.Domain.Library;
using Manhattan.Domain.Limits;
using Manhattan.Domain.Schematics;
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
        var stored = await ReadFileAsync(13);

        var written = StoredDesign.Write(StoredDesign.Read(stored));

        Assert.True(JsonNode.DeepEquals(JsonNode.Parse(stored), JsonNode.Parse(written)), written);
    }

    [Theory]
    [InlineData(1)]
    [InlineData(2)]
    [InlineData(3)]
    [InlineData(4)]
    [InlineData(5)]
    [InlineData(6)]
    [InlineData(7)]
    [InlineData(8)]
    [InlineData(9)]
    [InlineData(10)]
    [InlineData(11)]
    [InlineData(12)]
    public async Task A_design_of_an_older_format_is_read_and_from_then_on_is_the_same(int format)
    {
        var stored = await ReadFileAsync(format);

        var written = StoredDesign.Write(StoredDesign.Read(stored));

        Assert.Equal(written, StoredDesign.Write(StoredDesign.Read(written)));
        Assert.Equal(PartsOf(stored), PartsOf(written));

        static IEnumerable<string> PartsOf(string design) =>
            JsonNode.Parse(design)!["parts"]!.AsArray().Select(part => $"{part!["reference"]} {part["component"]} {part["value"]}");
    }

    [Fact]
    public async Task What_was_a_voltage_on_a_net_is_a_supply_from_that_net_to_ground()
    {
        var bench = StoredDesign.Read(await ReadFileAsync(12)).Bench;

        Assert.Equal(
            [
                new("I1", SupplyKind.Current, 10e-6, "OUT", "GND"),
                new("V+", SupplyKind.Voltage, 12, "V+", "GND"),
                new("V-", SupplyKind.Voltage, -12.5, "V-", "GND"),
                new Supply("V1", SupplyKind.Voltage, 5, "OUT", "GND"),
            ],
            bench.Supplies.Values.OrderBy(supply => supply.Name, StringComparer.Ordinal));
        Assert.Equal(new BenchEnvironment(40), bench.Environment);
        Assert.Equal("V+", bench.Ac!.Excitation!.Subject);
    }

    [Fact]
    public async Task What_named_such_a_net_names_its_supply_also_when_that_cannot_have_the_same_name()
    {
        var stored = JsonNode.Parse(await ReadFileAsync(12))!.AsObject();
        var bench = stored["bench"]!;
        bench["sources"] = JsonNode.Parse("""{ "X1": 5, "V-": -5 }""");
        bench["ac"]!["excitation"]!["subject"] = "X1";
        bench["ac"]!["traces"] = JsonNode.Parse("""{ "kind": "supply", "subject": "X1", "opposite": "V-", "from": 1, "to": 5, "step": 1 }""");
        bench["acChannels"] = JsonNode.Parse("""[{ "reading": "I(X1)", "reference": "X1", "quantity": "magnitude" }]""");
        bench["transient"] = null;

        var read = StoredDesign.Read(stored.ToJsonString()).Bench;

        // There is a part X1.
        Assert.Equal(new Supply("X1 2", SupplyKind.Voltage, 5, "X1", "GND"), read.Supplies["X1 2"]);
        Assert.Equal("-X1 2.Voltage", read.Supplies["V-"].Formula);
        Assert.Equal("X1 2", read.Ac!.Excitation!.Subject);
        Assert.Equal(new(SweepKind.Voltage, "X1 2"), read.Ac.Traces!.Parameter);
        Assert.Equal([new AcChannel("X1 2.Current", "X1", AcQuantity.Magnitude)], read.AcChannels!.Value);
    }

    [Theory]
    [InlineData(null)]
    [InlineData(25.0)]
    [InlineData(-40.0)]
    public void An_environment_is_stored(double? celsius)
    {
        var environment = celsius is { } degrees ? new BenchEnvironment(degrees) : null;

        var read = StoredDesign.Read(StoredDesign.Write(Design.Empty.SetEnvironment(environment)));

        Assert.Equal(environment, read.Bench.Environment);
    }

    [Fact]
    public void The_formulas_of_a_supply_and_an_environment_are_stored()
    {
        var resistor = new NewPart("R1", "resistor") { Value = "1k", Nets = new Dictionary<string, string> { ["1"] = "A", ["2"] = "B" } };
        var supply = new Supply("V2", SupplyKind.Voltage, 1, "A", "B", Formula: "V1.Voltage / 10");
        var design = Design.Empty.AddPart(resistor).SetSupply(supply).SetEnvironment(new(25, "V1.Voltage * 5"));

        var read = StoredDesign.Read(StoredDesign.Write(design)).Bench;

        Assert.Equal(supply, read.Supplies["V2"]);
        Assert.Equal("V1.Voltage * 5", read.Environment!.Formula);
    }

    [Fact]
    public void A_sweeper_is_stored()
    {
        var sweeper = new Sweeper("S1", 1e-6, 1e-3, Points: 31, IsLog: true, SweepSeries.E12, SweepQuantity.Current, EndFormula: "IC.Current");

        var read = StoredDesign.Read(StoredDesign.Write(Design.Empty.SetSweeper(sweeper)));

        Assert.Equal(sweeper, Assert.Single(read.Bench.Sweepers).Value);
    }

    [Fact]
    public void A_plotter_is_stored()
    {
        var plotter = new Plotter("P1", "VCE.Current", "VCE.Current / IB.Current", IsLogX: true, IsLogY: false, Series: "VCE.Voltage");

        var read = StoredDesign.Read(StoredDesign.Write(Design.Empty.SetPlotter(plotter)));

        Assert.Equal(plotter, Assert.Single(read.Bench.Plotters).Value);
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
    public async Task The_fifth_format_has_limits_and_which_parts_they_were_chosen_for()
    {
        var design = StoredDesign.Read(await ReadFileAsync(5));

        Assert.Equal(["BC546B", "Can"], design.LimitSets.Keys);
        Assert.Equal("Can", design.Parts["X1"].ChosenLimits);
        var power = design.LimitSets["BC546B"].Limits[1];
        Assert.Equal((0.625, new PowerCondition(25, ThermalReference.Ambient, 150)), (power.Max, power.At));
    }

    [Fact]
    public async Task Before_the_sixth_format_a_part_was_only_off_the_board_on_purpose()
    {
        var part = StoredDesign.Read(await ReadFileAsync(5)).Parts["X2"];

        Assert.True(part.IsKeptOffBoard);
        Assert.False(part.NeedsFootprint);
    }

    [Fact]
    public async Task The_sixth_format_tells_a_missing_footprint_from_a_part_that_is_kept_off_the_board()
    {
        var design = StoredDesign.Read(await ReadFileAsync(6));

        Assert.Equal(["X3"], design.Parts.Values.Where(part => part.NeedsFootprint).Select(part => part.Reference));
        Assert.Equal(["X2"], design.Parts.Values.Where(part => part.IsKeptOffBoard).Select(part => part.Reference));
    }

    [Fact]
    public async Task The_seventh_format_says_how_small_signals_are_measured()
    {
        var design = StoredDesign.Read(await ReadFileAsync(7));

        Assert.Equal(
            new AcSetup(
                new(10, 1e6, 50),
                new(ExcitationKind.Voltage, "V+", 0.5, 30),
                new(new(SweepKind.Capacitance, "C1"), 0.000001m, 0.000003m, 0.000001m),
                HasTraces: false),
            design.Bench.Ac);
        Assert.Equal([new("VOUT", "VIN", AcQuantity.Gain), new AcChannel("Ic(Q2)", null, AcQuantity.UnwrappedPhase)], design.Bench.AcChannels!.Value);
    }

    [Fact]
    public async Task The_eighth_format_says_how_a_circuit_is_measured_over_the_time()
    {
        var design = StoredDesign.Read(await ReadFileAsync(8));

        var transient = design.Bench.Transient!;
        Assert.Equal(
            [
                new(ExcitationKind.Voltage, "V+", new SineWave(12, 0.5, 100, 90, 0.001)),
                new(ExcitationKind.Voltage, "V-", new PulseWave(-5, 5, 2e-7, 3e-7, 9.8e-6, 2e-5, 5e-6)),
                new(ExcitationKind.Voltage, "VA", new SquareWave(0, 5, 1000, 1e-6, 2e-6, 30)),
                new(ExcitationKind.Voltage, "VB", new TriangleWave(-1, 1, 1000, 25)),
                new(ExcitationKind.Current, "I1", new StepWave(0, 0.001, 1e-8, 1e-6)),
                new Signal(ExcitationKind.Current, "I2", null),
            ],
            transient.Signals);
        Assert.Equal(
            new TransientSetup(
                transient.Signals, 0.001, 0.02, null, StartPoint.FirstLevel, IntegrationMethod.Gear, IsVerified: false,
                new(new(SweepKind.SignalEdge, "V-"), 1e-7m, 3e-7m, 1e-7m)),
            transient);
        Assert.Equal([new Channel("VOUT")], design.Bench.TransientChannels!.Value);
        Assert.Equal(new PulseCondition(0.005, null), design.LimitSets["BC546B"].Limits[1].Pulse);
    }

    [Fact]
    public async Task The_ninth_format_says_which_part_a_spectrum_is_of() => Assert.Equal(
        new SpectrumSetup(Periods: 12, EndsAt: 0.018, UpTo: null, SpectrumWindow.Hann),
        StoredDesign.Read(await ReadFileAsync(9)).Bench.Spectrum);

    [Fact]
    public async Task Before_the_tenth_format_a_sweep_goes_by_its_step_and_after_it_can_go_by_points()
    {
        Assert.Null(StoredDesign.Read(await ReadFileAsync(9)).Bench.Ac!.Traces!.Points);
        Assert.Equal(3, StoredDesign.Read(await ReadFileAsync(10)).Bench.Ac!.Traces!.Points);
    }

    [Theory]
    [InlineData("isolation", "20")]
    [InlineData("wires", null)]
    public async Task What_cannot_be_read_any_more_is_not_the_fault_of_who_asks(string field, string? value)
    {
        var stored = JsonNode.Parse(await ReadFileAsync(5))!.AsObject();
        stored.Remove(field);
        if (value is not null)
        {
            stored[field] = JsonNode.Parse(value);
        }

        Assert.Throws<InvalidDataException>(() => StoredDesign.Read(stored.ToJsonString()));
    }

    /// <summary>
    /// These names are in the database of existing projects. Add a new one here, but never change or remove one: a design
    /// that has it could not be read any more.
    /// </summary>
    [Fact]
    public void The_names_in_stored_designs_stay_as_they_are()
    {
        Assert.Equal("Unknown None Resistor Trimmer Capacitor Diode Npn Pnp CurrentSource Inductor", NamesOf<Behavior>());
        Assert.Equal("Axial Can Box Chip To92 PowerTab Trimmer Dip Row", NamesOf<PackageShape>());
        Assert.Equal("None Solid Open Body", NamesOf<Fill>());
        Assert.Equal("Start Middle End", NamesOf<TextAnchor>());
        Assert.Equal("Name Flag Ground Power Terminal", NamesOf<LabelStyle>());
        Assert.Equal("Npn Pnp Diode", NamesOf<ModelKind>());
        Assert.Equal("Voltage Current Sweeper Resistance Trimmer Temperature Capacitance Inductance SignalVoltage SignalCurrent SignalFrequency SignalEdge SignalWidth SignalDelay", NamesOf<SweepKind>());
        Assert.Equal("Voltage Current", NamesOf<ExcitationKind>());
        Assert.Equal("Gain Magnitude Phase UnwrappedPhase GroupDelay", NamesOf<AcQuantity>());
        Assert.Equal("Rest FirstLevel", NamesOf<StartPoint>());
        Assert.Equal("Trapezoidal Gear", NamesOf<IntegrationMethod>());
        Assert.Equal("BlackmanHarris Hann Rectangular", NamesOf<SpectrumWindow>());
        Assert.Equal(
            "CollectorEmitterVoltage CollectorBaseVoltage EmitterBaseVoltage CollectorCurrent BaseCurrent ReverseVoltage ForwardCurrent Voltage WiperCurrent Power PeakCollectorCurrent PeakBaseCurrent PeakForwardCurrent",
            NamesOf<LimitKind>());
        Assert.Equal("Ambient Case", NamesOf<ThermalReference>());
        Assert.Equal([0, 90, 180, 270], Enum.GetValues<Turn>().Select(turn => (int)turn));
    }

    private static string NamesOf<T>()
        where T : struct, Enum => string.Join(' ', Enum.GetNames<T>());

    private static Task<string> ReadFileAsync(int format) => File.ReadAllTextAsync(
        Path.Combine(AppContext.BaseDirectory, "Projects", $"stored-design-{format}.json"), TestContext.Current.CancellationToken);
}
