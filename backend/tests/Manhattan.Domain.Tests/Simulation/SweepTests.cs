using Manhattan.Domain.Designs;
using Manhattan.Domain.Schematics;
using Manhattan.Domain.Simulation;

namespace Manhattan.Domain.Tests.Simulation;

public sealed class SweepTests
{
    private static readonly Design Design = Design.Empty
        .AddPart(new("RV1", "trimmer") { Value = "10k" })
        .AddPart(new("R1", "resistor") { Value = "1k" })
        .SetLabels([new NetLabel(new(0, 0), "V+"), new NetLabel(new(5, 5), "V-")]);

    private static readonly SweepParameter Trimmer = new(SweepKind.Trimmer, "RV1");
    private static readonly SweepParameter Temperature = new(SweepKind.Temperature);

    private static Sweep Of(SweepAxis x, SweepAxis? traces = null) => new(x, traces);

    [Fact]
    public void The_values_are_exact_and_stop_before_the_end_when_the_steps_do_not_fit()
    {
        Assert.Equal([0.1m, 0.2m, 0.3m], new SweepAxis(Trimmer, 0.1m, 0.3m, 0.1m).Values);
        Assert.Equal([0m, 30m, 60m, 90m], new SweepAxis(Trimmer, 0, 100, 30).Values);
        Assert.Equal(121, new SweepAxis(Trimmer, 30, 90, 0.5m).Count);
    }

    [Fact]
    public void Points_have_both_ends_and_are_as_far_apart()
    {
        Assert.Equal([0m, 50m, 100m], new SweepAxis(Trimmer, 0, 100, 30, Points: 3).Values);
        var thirds = new SweepAxis(Trimmer, 0, 1, 0.1m, Points: 4).Values.ToList();

        Assert.Equal(1m, thirds[^1]);
        // So few digits that it is the same after a double.
        Assert.Equal(thirds[1], (decimal)(double)thirds[1]);
        Assert.Throws<DomainException>(() => new SweepAxis(Trimmer, 0, 1, 0.1m, Points: 1).Count);
    }

    [Fact]
    public void Logarithmic_points_are_each_the_same_factor_apart_with_both_ends()
    {
        Assert.Equal([1m, 10m, 100m, 1000m], new SweepAxis(Trimmer, 1, 1000, 1, Points: 4, IsLogarithmic: true).Values);
        var values = new SweepAxis(Temperature, 0.000001m, 0.001m, 1, Points: 7, IsLogarithmic: true).Values.ToList();

        Assert.Equal([0.000001m, 0.001m], [values[0], values[^1]]);
        Assert.Equal(0.00001m, values[2]);
        Assert.Equal(values[3], (decimal)(double)values[3]);
    }

    [Fact]
    public void A_logarithmic_axis_starts_above_0_and_goes_by_points()
    {
        Assert.Throws<DomainException>(() => new SweepAxis(Trimmer, 0, 100, 1, Points: 3, IsLogarithmic: true).Count);
        Assert.Throws<DomainException>(() => new SweepAxis(Trimmer, 1, 100, 1, IsLogarithmic: true).Count);
    }

    [Fact]
    public void Listed_values_are_measured_from_low_to_high_and_each_once()
    {
        var axis = new SweepAxis(Temperature, 0, 50, 50, Listed: [125, -40, 25]);

        Assert.Equal([-40m, 25m, 125m], axis.Values);
        Assert.Equal(3, axis.Count);
        Assert.Equal("Temperature at -40, 25, 125 °C", axis.ToString());
        Assert.Throws<DomainException>(() => new SweepAxis(Temperature, 0, 50, 50, Listed: [25, 25]).Count);
        Assert.Throws<DomainException>(() => new SweepAxis(Temperature, 0, 50, 50, Listed: []).Count);
    }

    [Fact]
    public void Listed_values_count_in_what_a_sweep_refuses_and_compare_by_value()
    {
        var hot = new SweepAxis(Temperature, 0, 50, 50, Listed: [-40, 400]);

        Assert.Throws<DomainException>(() => Of(new(Trimmer, 10, 20, 10), hot).Check(Design));
        Assert.Equal(new SweepAxis(Temperature, 0, 50, 50, Listed: [1, 2]), new SweepAxis(Temperature, 0, 50, 50, Listed: [1m, 2m]));
        Assert.NotEqual(new SweepAxis(Temperature, 0, 50, 50, Listed: [1]), new SweepAxis(Temperature, 0, 50, 50));
    }

    [Fact]
    public void Goes_through_the_first_parameter_for_every_value_of_the_second_and_leaves_the_design_alone()
    {
        var points = Of(new(Trimmer, 10, 20, 10), new(Temperature, 0, 50, 50)).Over(Design)
            .Select(point => (point.Bench.Temperature, point.Bench.Trimmers["RV1"]));

        Assert.Equal([(0, 10), (0, 20), (50, 10), (50, 20)], points);
        Assert.Empty(Design.Bench.Trimmers);
    }

    [Fact]
    public void A_supply_is_as_much_above_ground_as_below()
    {
        var points = Of(new(new(SweepKind.Supply, "V+", "V-"), 9, 12, 3)).Over(Design).Select(point => point.Bench.Sources);

        Assert.Equal([(9, -9), (12, -12)], points.Select(sources => (sources["V+"], sources["V-"])));
    }

    [Fact]
    public void A_small_value_is_one_the_circuit_can_read()
    {
        var resistance = Of(new(new(SweepKind.Resistance, "R1"), 0.00001m, 0.00002m, 0.00001m)).Over(Design).First().Parts["R1"].Value;

        Assert.Equal(1e-5, Quantity.Parse(resistance, "Ω"));
    }

    [Fact]
    public void A_value_that_the_circuit_cannot_read_is_refused_before_anything_is_measured()
    {
        var sweep = Of(new(new(SweepKind.Resistance, "R1"), 1, 10_000_000_000_000_000m, 5_000_000_000_000_000m));

        Assert.Contains("too large", Assert.Throws<DomainException>(() => sweep.Check(Design)).Message, StringComparison.Ordinal);
    }

    [Fact]
    public void Follows_a_part_that_gets_another_name()
    {
        Channel[] channels = [new("I(RV1.1-2)"), new("RV1.2"), new("Ic(RV10)"), new("V+", IsAbsolute: true)];

        var bench = Design.SetSweep(Of(new(Trimmer, 0, 100, 1))).SetChannels(channels).RenamePart("RV1", "RV2").Bench;

        Assert.Equal("RV2", bench.Sweep!.X.Parameter.Subject);
        Assert.Equal([new("I(RV2.1-2)"), new("RV2.2"), new("Ic(RV10)"), new("V+", IsAbsolute: true)], bench.Channels!);
    }

    [Fact]
    public void Nobody_chose_is_not_the_same_as_nothing_to_see()
    {
        Assert.Null(Design.Bench.Channels);
        Assert.Empty(Design.SetChannels([]).Bench.Channels!);
        Assert.Throws<DomainException>(() => Design.SetChannels([.. Enumerable.Range(1, 9).Select(k => new Channel($"V(R{k})"))]));
        Assert.Throws<DomainException>(() => Design.SetChannels([new(" ")]));
    }

    [Fact]
    public void Refuses_what_cannot_be_swept()
    {
        Refused("above 0", Of(new(Trimmer, 0, 100, 0)));
        Refused("has to go up", Of(new(Trimmer, 100, 0, 1)));
        Refused("at least two", Of(new(Trimmer, 10, 10, 1)));
        Refused("at most 5000 points. RV1 alone", Of(new(Trimmer, 0, 100, 0.0001m)));
        Refused("at most 5000 points. This one has 10050", Of(new(Trimmer, 0, 100, 0.5m), new(Temperature, 0, 49, 1)));
        Refused("at most 50 traces", Of(new(Trimmer, 0, 100, 50), new(Temperature, 0, 50, 1)));
        Refused("from 0 to 100%, not 101%", Of(new(Trimmer, 0, 101, 1)));
        Refused("from -55 to 175", Of(new(Temperature, 0, 200, 10)));
        Refused("R1 is no trimmer", Of(new(new(SweepKind.Trimmer, "R1"), 0, 100, 1)));
        Refused("RV1 is no resistor", Of(new(new(SweepKind.Resistance, "RV1"), 1, 100, 1)));
        Refused("stay above 0", Of(new(new(SweepKind.Resistance, "R1"), 0, 100, 1)));
        Refused("no part \"R9\"", Of(new(new(SweepKind.Resistance, "R9"), 1, 100, 1)));
        Refused("two nets", Of(new(new(SweepKind.Supply, "V+"), 0, 10, 1)));
        Refused("change the same thing", Of(new(new(SweepKind.Voltage, "V+"), 0, 10, 1), new(new(SweepKind.Supply, "V+", "V-"), 0, 10, 5)));
    }

    private static void Refused(string reason, Sweep sweep) =>
        Assert.Contains(reason, Assert.Throws<DomainException>(() => Design.SetSweep(sweep)).Message, StringComparison.Ordinal);
}
