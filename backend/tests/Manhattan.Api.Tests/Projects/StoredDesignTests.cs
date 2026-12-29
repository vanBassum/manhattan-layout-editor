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
        var stored = await ReadFileAsync(12);

        var written = StoredDesign.Write(StoredDesign.Read(stored));

        Assert.True(JsonNode.DeepEquals(JsonNode.Parse(stored), JsonNode.Parse(written)), written);
    }

    [Fact]
    public async Task Before_the_twelfth_format_there_are_no_supplies_on_the_bench()
    {
        var eleventh = JsonNode.Parse(await ReadFileAsync(11))!.AsObject();

        var written = JsonNode.Parse(StoredDesign.Write(StoredDesign.Read(eleventh.ToJsonString())))!.AsObject();

        eleventh["format"] = 12;
        WithoutSupplies(eleventh);
        Assert.True(JsonNode.DeepEquals(eleventh, written), written.ToJsonString());
    }

    [Fact]
    public async Task The_twelfth_format_has_supplies_between_two_terminals()
    {
        var bench = StoredDesign.Read(await ReadFileAsync(12)).Bench;

        Assert.Equal(
            [new Supply("I1", SupplyKind.Current, 10e-6, "OUT", "GND"), new Supply("V1", SupplyKind.Voltage, 5, "OUT", "GND")],
            bench.Supplies.Values);
    }

    [Theory]
    [InlineData(null)]
    [InlineData(25.0)]
    [InlineData(-40.0)]
    public void An_environment_is_stored(double? celsius)
    {
        var read = StoredDesign.Read(StoredDesign.Write(Design.Empty.SetTemperature(celsius)));

        Assert.Equal(celsius, read.Bench.Environment);
    }

    [Fact]
    public void The_formulas_of_a_supply_and_an_environment_are_stored()
    {
        var resistor = new NewPart("R1", "resistor") { Value = "1k", Nets = new Dictionary<string, string> { ["1"] = "A", ["2"] = "B" } };
        var supply = new Supply("V2", SupplyKind.Voltage, 1, "A", "B", Formula: "V1.Voltage / 10");
        var design = Design.Empty.AddPart(resistor).SetSupply(supply).SetTemperature(25, "V1.Voltage * 5");

        var read = StoredDesign.Read(StoredDesign.Write(design)).Bench;

        Assert.Equal(supply, read.Supplies["V2"]);
        Assert.Equal("V1.Voltage * 5", read.EnvironmentFormula);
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
    public async Task A_design_of_the_first_format_is_the_same_with_nothing_on_its_bench()
    {
        var first = JsonNode.Parse(await ReadFileAsync(1))!.AsObject();

        var written = JsonNode.Parse(StoredDesign.Write(StoredDesign.Read(first.ToJsonString())))!.AsObject();

        first["format"] = 12;
        WithoutLimits(first);
        WithKeptOffBoard(first);
        first["library"]![0]!["behavior"] = "unknown";
        first["bench"] = JsonNode.Parse("""{ "sources": {}, "trimmers": {}, "temperature": 25, "models": {}, "sweep": null, "channels": null, "ac": null, "acChannels": null, "transient": null, "transientChannels": null, "spectrum": null, "supplies": [] }""");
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

        second["format"] = 12;
        WithoutSupplies(second);
        WithoutLimits(second);
        WithKeptOffBoard(second);
        second["bench"]!["sweep"] = null;
        second["bench"]!["channels"] = null;
        WithoutSignals(second);
        Assert.True(JsonNode.DeepEquals(second, written), written.ToJsonString());
    }

    [Fact]
    public async Task In_the_third_format_the_channels_are_in_the_sweep_which_is_always_on()
    {
        var third = StoredDesign.Write(StoredDesign.Read(await ReadFileAsync(3)));

        var fourth = JsonNode.Parse(await ReadFileAsync(4))!.AsObject();
        fourth["format"] = 12;
        WithoutSupplies(fourth);
        WithoutSignals(fourth);
        WithPoints(fourth);
        WithoutLimits(fourth);
        WithKeptOffBoard(fourth);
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
        Assert.Equal("Voltage Supply Current Resistance Trimmer Temperature Capacitance Inductance SignalVoltage SignalCurrent SignalFrequency SignalEdge SignalWidth SignalDelay", NamesOf<SweepKind>());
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

    /// <summary>As a design of before there were any is written now.</summary>
    private static void WithoutSupplies(JsonObject design) => design["bench"]!["supplies"] = new JsonArray();

    private static void WithoutLimits(JsonObject design)
    {
        design["limits"] = new JsonArray();
        foreach (var part in design["parts"]!.AsArray())
        {
            part!["limits"] = null;
        }
    }

    /// <summary>As a design of before a footprint could be missing is written now.</summary>
    private static void WithKeptOffBoard(JsonObject design)
    {
        foreach (var part in design["parts"]!.AsArray())
        {
            part!["isKeptOffBoard"] = part["board"] is null;
        }
    }

    /// <summary>As a sweep of before there were points is written now.</summary>
    private static void WithPoints(JsonObject design)
    {
        foreach (var axis in new[] { design["bench"]!["sweep"]?["x"], design["bench"]!["sweep"]?["traces"] })
        {
            if (axis is JsonObject found)
            {
                found["points"] = null;
            }
        }
    }

    /// <summary>As a design of before small signals could be measured is written now.</summary>
    private static void WithoutSignals(JsonObject design)
    {
        design["bench"]!["ac"] = null;
        design["bench"]!["acChannels"] = null;
        design["bench"]!["transient"] = null;
        design["bench"]!["transientChannels"] = null;
        design["bench"]!["spectrum"] = null;
    }

    [Fact]
    public async Task The_eleventh_format_says_what_is_along_x_and_has_logarithmic_and_listed_values()
    {
        var bench = StoredDesign.Read(await ReadFileAsync(11)).Bench;

        Assert.Equal(new Channel("Ic(Q2)", IsAbsolute: true), bench.X);
        Assert.True(bench.Sweep!.X.IsLogarithmic);
        Assert.Equal([9m, 12m, 15m], bench.Sweep.Traces!.Values);
        Assert.Null(StoredDesign.Read(await ReadFileAsync(10)).Bench.X);
    }

    private static Task<string> ReadFileAsync(int format) => File.ReadAllTextAsync(
        Path.Combine(AppContext.BaseDirectory, "Projects", $"stored-design-{format}.json"), TestContext.Current.CancellationToken);
}
