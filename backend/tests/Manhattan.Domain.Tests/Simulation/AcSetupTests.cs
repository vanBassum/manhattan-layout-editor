using Manhattan.Domain.Designs;
using Manhattan.Domain.Simulation;

namespace Manhattan.Domain.Tests.Simulation;

public sealed class AcSetupTests
{
    private static readonly Design Filter = Design.Empty
        .AddPart(new("R1", "resistor") { Value = "1k", Nets = Nets("IN", "OUT") })
        .AddPart(new("C1", "capacitor") { Value = "1uF", Nets = Nets("OUT", "GND") })
        .AddPart(new("I1", "current-source") { Value = "1mA", Nets = Nets("GND", "OUT") })
        .SetSource("IN", 0);

    private static readonly FrequencyRange Audio = new(20, 20_000, 10);

    private static Dictionary<string, string> Nets(params string[] nets) => nets.Index().ToDictionary(net => $"{net.Index + 1}", net => net.Item);

    [Fact]
    public void A_decade_has_its_number_of_points_and_the_end_counts_as_well()
    {
        var values = new FrequencyRange(1, 1e8, 100).Values;

        Assert.Equal(801, values.Count);
        Assert.Equal(1, values[0]);
        Assert.Equal(10, values[100], 1e-12);
        Assert.Equal(1e8, values[^1], 1e-4);
        Assert.Equal([100, 150, 200], new FrequencyRange(100, 200, 3, IsLogarithmic: false).Values);
    }

    [Fact]
    public void A_range_stops_before_an_end_that_its_steps_do_not_reach() =>
        Assert.Equal([10, 100], new FrequencyRange(10, 500, 1).Values);

    [Theory]
    [InlineData(0, 100, 10, "At 0 Hz")]
    [InlineData(100, 10, 10, "go up")]
    [InlineData(10, double.NaN, 10, "go up")]
    [InlineData(10, 11, 1, "at least two")]
    [InlineData(10, 100, 0, "at least two")]
    [InlineData(1, 1e9, 1000, "at most 2000")]
    public void Refuses_what_is_no_range(double from, double to, int points, string because) =>
        Refused(because, () => Filter.SetAc(new(new(from, to, points), null)));

    [Fact]
    public void The_signal_comes_in_at_a_source_that_is_there()
    {
        Refused("There are IN, I1", () => Filter.SetAc(new(Audio, new(ExcitationKind.Voltage, "OUT"))));
        Refused("no source on a net \"I1\"", () => Filter.SetAc(new(Audio, new(ExcitationKind.Voltage, "I1"))));
        Refused("above 0", () => Filter.SetAc(new(Audio, new(ExcitationKind.Voltage, "IN", Amplitude: 0))));
        Refused("phase", () => Filter.SetAc(new(Audio, new(ExcitationKind.Voltage, "IN", Phase: 1000))));

        Assert.Null(Filter.SetAc(new(Audio, null)).Bench.Ac!.Excitation);
    }

    [Fact]
    public void Every_trace_is_the_design_with_another_value()
    {
        var ac = new AcSetup(Audio, null, new(new(SweepKind.Capacitance, "C1"), 0.000001m, 0.000003m, 0.000001m));

        Assert.Equal(["0.000001", "0.000002", "0.000003"], ac.Over(Filter).Select(design => design.Parts["C1"].Value));
        Assert.Equal([Filter], (ac with { HasTraces = false }).Over(Filter));
        Refused("no capacitor", () => Filter.SetAc(ac with { Traces = new(new(SweepKind.Capacitance, "R1"), 1, 2, 1) }));
        Refused("at most 50 traces", () => Filter.SetAc(ac with { Traces = new(new(SweepKind.Temperature), 0, 50, 1) }));
        Refused("at most 50000 points", () => Filter.SetAc(new(new(1, 1e6, 200), null, new(new(SweepKind.Temperature), 0, 49, 1))));
    }

    [Fact]
    public void Traces_that_are_off_are_only_remembered_also_when_their_part_is_gone()
    {
        var gone = new SweepAxis(new(SweepKind.Capacitance, "C9"), 1, 2, 1);

        Refused("no part \"C9\"", () => Filter.SetAc(new(Audio, null, gone)));
        Refused("no part \"C9\"", () => Filter.SetTransient(new([], Traces: gone)));
        Refused("no part \"C9\"", () => Filter.SetSweep(new(gone with { Parameter = new(SweepKind.Resistance, "C9") }, null)));

        Assert.Equal(gone, Filter.SetAc(new(Audio, null, gone, HasTraces: false)).Bench.Ac!.Traces);
        Assert.Equal(gone, Filter.SetTransient(new([], Traces: gone, HasTraces: false)).Bench.Transient!.Traces);
        Assert.Equal(gone, Filter.SetSweep(new(gone, null, IsEnabled: false)).Bench.Sweep!.X);

        // Nor do they count for how much there is to measure.
        var many = new SweepAxis(new(SweepKind.Temperature), 0, 49, 1);
        Assert.NotNull(Filter.SetAc(new(new(1, 1e6, 200), null, many, HasTraces: false)));
    }

    [Fact]
    public void A_capacitor_does_nothing_at_rest() =>
        Refused("at rest", () => Filter.SetSweep(new(new(new(SweepKind.Capacitance, "C1"), 1, 2, 1), null)));

    [Fact]
    public void Renaming_a_part_renames_it_in_everything_that_is_measured()
    {
        var bench = Filter
            .SetAc(new(Audio, new(ExcitationKind.Current, "I1"), new(new(SweepKind.Capacitance, "C1"), 1, 2, 1)))
            .SetAcChannels([new("I(C1)", "I(I1)", AcQuantity.Gain)])
            .RenamePart("I1", "IIN").RenamePart("C1", "C9").Bench;

        Assert.Equal("IIN", bench.Ac!.Excitation!.Subject);
        Assert.Equal("C9", bench.Ac.Traces!.Parameter.Subject);
        Assert.Equal([new AcChannel("I(C9)", "I(IIN)", AcQuantity.Gain)], bench.AcChannels!.Value);
    }

    [Fact]
    public void A_gain_is_of_two_readings() =>
        Refused("needs a reference", () => Filter.SetAcChannels([new("OUT", null, AcQuantity.Gain)]));

    private static void Refused(string because, Func<Design> edit) =>
        Assert.Contains(because, Assert.Throws<DomainException>(edit).Message, StringComparison.Ordinal);
}
