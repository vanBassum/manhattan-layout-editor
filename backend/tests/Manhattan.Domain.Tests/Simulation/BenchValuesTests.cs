using Manhattan.Domain.Designs;
using Manhattan.Domain.Schematics;
using Manhattan.Domain.Simulation;

namespace Manhattan.Domain.Tests.Simulation;

/// <summary>What instruments are set to when their formulas name each other.</summary>
public sealed class BenchValuesTests
{
    private static readonly Design Terminals = Design.Empty
        .SetLabels([new NetLabel(new(0, 0), "C"), new NetLabel(new(5, 0), "B"), new NetLabel(new(10, 0), "E")]);

    private static Supply Current(string name, double amps, string formula = "") => new(name, SupplyKind.Current, amps, "B", "E", formula);

    private static Design With(params Supply[] supplies) => supplies.Aggregate(Terminals, (design, supply) => design.SetSupply(supply));

    private static IEnumerable<string> Problems(Design design) =>
        new Circuit(design).Gaps.Where(gap => gap.Kind == GapKind.Bench && gap.Message.Contains(": ", StringComparison.Ordinal)).Select(gap => gap.Message);

    [Fact]
    public void A_chain_is_worked_out_in_the_order_that_it_needs()
    {
        var design = With(Current("A", 7, "B.Current * 2"), Current("B", 7, "C.Current + 1"), Current("C", 3))
            .SetEnvironment(new(25, "A.Current / 1 A * 5 °C"));

        var numbers = design.Bench.InNumbers;

        Assert.Empty(Problems(design));
        Assert.Equal([8, 4, 3], new[] { "A", "B", "C" }.Select(name => numbers.Supplies[name].Value));
        Assert.Equal(40, numbers.Environment!.Celsius);
    }

    [Fact]
    public void A_circle_is_told_at_every_setting_in_it_and_at_what_uses_it()
    {
        const string circle = "This goes round in a circle: A.Current → B.Current → A.Current.";

        Assert.Equal(
            [$"A.Current: {circle}", $"B.Current: {circle}", "X.Current: A.Current has no value."],
            Problems(With(Current("X", 1, "A.Current"), Current("A", 1, "B.Current"), Current("B", 1, "A.Current"), Current("OK", 2))).Order());
    }

    [Theory]
    [InlineData("A.Current", "A.Current: This goes round in a circle: A.Current → A.Current.")]
    [InlineData("B.Voltage", "A.Current: There is no setting \"B.Voltage\".")]
    [InlineData("B.Current / 0", "A.Current: This has no value, as when it is divided by 0.")]
    [InlineData("B.Current * 1 kΩ", "A.Current: This is in V, and it has to be in A.")]
    [InlineData("5 V / 10 kΩ", null)]
    public void A_formula_without_a_value_for_its_setting_says_why(string formula, string? problem) =>
        Assert.Equal(problem is null ? [] : [problem], Problems(With(Current("A", 1, formula), Current("B", 1))));

    [Fact]
    public void An_environment_refuses_a_temperature_that_it_cannot_have() =>
        Assert.Equal(
            ["Environment.Temperature: This gives 400 °C, which Environment.Temperature cannot be set to."],
            Problems(Design.Empty.SetEnvironment(new(25, "100 * 4"))));

    [Fact]
    public void Everything_that_names_a_sweeper_goes_along_with_it()
    {
        var design = With(Current("IC", 1, "S1.Value"), Current("IB", 1, "S1.Value / 10"))
            .SetSweeper(new("S1", 2, 5, Points: 4, IsLog: false, Quantity: SweepQuantity.Current));

        (double, double) At(Design at) => (at.Bench.InNumbers.Supplies["IC"].Value, at.Bench.InNumbers.Supplies["IB"].Value);

        Assert.Equal((2, 0.2), At(design));
        Assert.Equal([(2, 0.2), (3, 0.3), (4, 0.4), (5, 0.5)], Sweep.Of(design.Bench)!.Over(design).Select(At));
    }

    [Fact]
    public void A_sweeper_takes_its_range_from_formulas()
    {
        var design = Terminals.SetSupply(new("V1", SupplyKind.Voltage, 5, "C", "E")).SetSweeper(new(
            "S1", 0, 0, Points: 2, IsLog: false, Quantity: SweepQuantity.Voltage,
            StartFormula: "V1.Voltage / 10", EndFormula: "S1.Start + 2 V", PointsFormula: "S1.End / 500 mV"));

        Assert.Equal([0.5m, 1m, 1.5m, 2m, 2.5m], Sweep.Of(design.Bench)!.X.Values);

        // Along a series the points do not count, so neither does what is wrong with them.
        var broken = design.Bench.Sweepers["S1"] with { PointsFormula = "X9.Voltage" };
        Assert.Throws<DomainException>(() => Sweep.Of(design.SetSweeper(broken).Bench));
        Assert.Equal([0.68m, 1m, 1.5m, 2.2m], Sweep.Of(design.SetSweeper(broken with { Series = SweepSeries.E6 }).Bench)!.X.Values);
    }

    [Fact]
    public void A_range_cannot_follow_from_what_the_sweeper_drives()
    {
        var design = With(Current("A", 1, "S1.Value * 1 A"))
            .SetSweeper(new("S1", 0, 5, Points: 11, IsLog: false, EndFormula: "A.Current / 1 A"));

        Assert.All(Problems(design), problem => Assert.Contains("circle", problem, StringComparison.Ordinal));
        Assert.Contains("circle", Assert.Throws<DomainException>(() => Sweep.Of(design.Bench)).Message, StringComparison.Ordinal);
    }
}
