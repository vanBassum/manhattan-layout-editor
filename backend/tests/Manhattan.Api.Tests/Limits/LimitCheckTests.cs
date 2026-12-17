using Manhattan.Api.Tests.Simulation;
using Manhattan.Application.Simulation;
using Manhattan.Domain.Designs;
using Manhattan.Domain.Limits;
using Manhattan.Domain.Simulation;
using Manhattan.Infrastructure.Simulation;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.Logging.Abstractions;

namespace Manhattan.Api.Tests.Limits;

/// <summary>What parts get against what they can take, with the real simulator.</summary>
public sealed class LimitCheckTests(NgspiceFixture ngspice)
{
    private static CancellationToken Token => TestContext.Current.CancellationToken;

    private static Limit Of(LimitKind kind, double max) =>
        new(kind, max, kind == LimitKind.Power ? new(25, ThermalReference.Ambient, 150) : null);

    private static Design Limit(Design design, string part, params Limit[] limits) =>
        design.SetLimits(part, new(part, null, null, [], new("Test", null), limits)).UseLimits([part], part);

    private async Task<ICircuitSimulator> NgspiceAsync() => new NgspiceEngine(
        new ConfigurationBuilder().AddInMemoryCollection((await ngspice.SettingsAsync()).ToDictionary(setting => setting.Key, setting => (string?)setting.Value)).Build(),
        NullLogger<NgspiceEngine>.Instance);

    private async Task<DrawnOperatingPoint> MeasureAsync(Design design) =>
        await new OperatingPoint(new OneDesign(design), await NgspiceAsync()).MeasureAndDrawAsync(Guid.Empty, null, [], null, Token);

    private async Task<string> ExceededAsync(Design design) => string.Join(
        ", ", (await MeasureAsync(design)).Measurement.Limits!.Exceeded.Select(check => $"{check.Part} {check.Kind}"));

    [Fact]
    public async Task A_part_with_too_much_is_marked_and_the_measurement_stays_as_valid_as_it_was()
    {
        // 12 V on 1k is 144 mW.
        var design = Circuits.Of("R1 resistor 1k A GND", "R2 resistor 1k A GND").SetSource("A", 12);
        var limited = Limit(design, "R1", Of(LimitKind.Power, 0.125), Of(LimitKind.Voltage, 200));

        var (before, after) = (await MeasureAsync(design), await MeasureAsync(limited));

        Assert.Equal(MeasurementStatus.Valid, after.Measurement.Status);
        Assert.Equal(
            before.Things.SelectMany(thing => thing.Readings), after.Things.SelectMany(thing => thing.Readings));
        var check = Assert.Single(after.Measurement.Limits!.Exceeded);
        Assert.Equal(("R1", LimitKind.Power, "P(R1)", 0.144, 0.125, 1.152), (check.Part, check.Kind, check.Reading, check.Actual, check.Allowed, check.Share));
        Assert.Equal([LimitOutcome.Exceeded, LimitOutcome.Within], after.Checks.Select(check => check.Outcome));
        Assert.Equal((1, 2), (after.Measurement.Limits.Coverage.PartsWithLimits, after.Measurement.Limits.Coverage.Parts));
        Assert.Equal(["R1"], after.Drawing.Items.Where(item => item.Layer == Application.Drawings.Layer.Limits).Select(item => item.Part).Distinct());
        Assert.DoesNotContain(before.Drawing.Items, item => item.Layer == Application.Drawings.Layer.Limits);
    }

    [Fact]
    public async Task Without_a_valid_measurement_nothing_is_said()
    {
        var measured = await MeasureAsync(Limit(Circuits.Of("R1 resistor 1k A GND", "C1 capacitor 1uF A B"), "R1", Of(LimitKind.Power, 0.1)));

        Assert.Equal(MeasurementStatus.NotMeasured, measured.Measurement.Status);
        Assert.Null(measured.Measurement.Limits);
        Assert.Empty(measured.Checks);
    }

    [Theory]
    [InlineData("npn-cbe", "NPN", 1)]
    [InlineData("pnp-cbe", "PNP", -1)]
    public async Task An_npn_and_a_pnp_are_held_against_the_same_limits(string component, string type, int sign)
    {
        Design With(double supply, double drive) => Circuits.Of($"Q1 {component} X C B GND", "R1 resistor 1k V C", "R2 resistor 10k D B")
            .SetSource("V", sign * supply).SetSource("D", sign * drive).WithModel("X", $".model X {type}(IS=1e-14 BF=100)");
        Limit[] limits =
        [
            Of(LimitKind.CollectorEmitterVoltage, 9), Of(LimitKind.CollectorBaseVoltage, 12), Of(LimitKind.EmitterBaseVoltage, 5),
            Of(LimitKind.CollectorCurrent, 5e-3), Of(LimitKind.BaseCurrent, 1e-3),
        ];

        // Off with 10 V, and 4 V against its base.
        Assert.Equal("Q1 CollectorEmitterVoltage, Q1 CollectorBaseVoltage", await ExceededAsync(Limit(With(10, -4), "Q1", limits)));
        Assert.Equal("Q1 EmitterBaseVoltage", await ExceededAsync(Limit(With(5, -6), "Q1", limits)));

        // Saturated with nearly 10 mA.
        Assert.Equal("Q1 CollectorCurrent", await ExceededAsync(Limit(With(10, 5), "Q1", limits)));
    }

    [Theory]
    [InlineData(20, "")]
    [InlineData(30, "C1 Voltage")]
    [InlineData(-2, "C1 ReverseVoltage")]
    public async Task A_capacitor_with_a_plus_does_not_like_it_the_wrong_way_around(double volts, string exceeded) => Assert.Equal(
        exceeded,
        await ExceededAsync(Limit(
            Circuits.Of("C1 electrolytic 100uF A GND", "R1 resistor 1k A GND").SetSource("A", volts),
            "C1", Of(LimitKind.Voltage, 25), Of(LimitKind.ReverseVoltage, 1))));

    [Theory]
    [InlineData(-60, "D1 ReverseVoltage")]
    [InlineData(-40, "")]
    [InlineData(40, "D1 ForwardCurrent")]
    public async Task A_diode_has_a_limit_each_way(double volts, string exceeded) => Assert.Equal(
        exceeded,
        await ExceededAsync(Limit(
            Circuits.Of("D1 diode X GND A", "R1 resistor 1k IN A").SetSource("IN", volts).WithModel("X", ".model X D(IS=1e-14 N=1)"),
            "D1", Of(LimitKind.ReverseVoltage, 50), Of(LimitKind.ForwardCurrent, 0.02))));

    [Fact]
    public async Task A_small_part_of_a_trimmer_can_lose_as_much_less()
    {
        // 10 mA through a part of 1k: for the whole track that would be 100 mW, wherever the wiper is.
        async Task<double> PowerAsync(double percent) => (await MeasureAsync(Limit(
            Circuits.Of("RV1 trimmer 1k A GND B", "I1 current-source 10mA GND A", "R1 resistor 1k B GND").SetTrimmer("RV1", percent),
            "RV1", Of(LimitKind.Power, 0.5)))).Checks.Single().Actual;

        Assert.Equal(0.1, await PowerAsync(10), 1e-6);
        Assert.Equal(0.1, await PowerAsync(50), 1e-6);
    }

    [Fact]
    public async Task Another_model_does_not_change_the_limits()
    {
        var design = Limit(Circuits.OutputStage, "Q5", Of(LimitKind.CollectorEmitterVoltage, 80));

        var changed = design.WithModel("BD139", ".model OTHER NPN(IS=1e-13 BF=50)");

        Assert.Equal(80, (await MeasureAsync(changed)).Checks.Single().Allowed);
    }

    /// <summary>The values of "Sziklai demo". The BD139 can lose 1.25 W in air of 25 °C, and 0.75 W in air of 75 °C.</summary>
    [Fact]
    public async Task A_power_transistor_gets_too_hot_only_when_it_already_is_warm()
    {
        var values = new Dictionary<string, string>
        {
            ["RV1"] = "1k2",
            ["R2"] = "82",
            ["R3"] = "220",
            ["R5"] = "22",
            ["R6"] = "1k",
            ["R7"] = "82",
            ["R8"] = "22",
            ["R10"] = "220",
            ["R12"] = "0.47",
            ["R13"] = "0.47",
        };
        var design = values.Aggregate(Circuits.OutputStage, (design, value) => design.SetValue(value.Key, value.Value))
            .SetFootprint(["Q5"], "TO-126")
            .SetLimits("BD139", new("BD139", "BD139", "onsemi", ["TO-126"], new("onsemi BD139/D rev. 3", null), [Of(LimitKind.Power, 1.25)]))
            .SetSweep(new(new(new(SweepKind.Trimmer, "RV1"), 0, 100, 1), new(new(SweepKind.Temperature), 25, 75, 25)));
        var projects = new OneDesign(design);

        var sweep = new SweepRunner(projects, new OperatingPoint(projects, await NgspiceAsync()), TimeProvider.System);
        var result = await sweep.MeasureAsync(Guid.Empty, null, [], ["P(Q5)"], Token);

        Assert.Empty(result.Failed);
        var exceeded = Assert.Single(result.Limits.Exceeded);
        Assert.Equal(("Q5", LimitKind.Power, "P(Q5)"), (exceeded.Part, exceeded.Kind, exceeded.Reading));
        var range = Assert.Single(exceeded.Ranges);
        Assert.Equal((202 + 40, 202 + 41, 202 + 41), (range.From, range.To, range.Worst));
        Assert.Equal(0.759, range.Actual, 1e-3);
        Assert.Equal(0.75, range.Allowed, 1e-12);
        Assert.Equal(result.Columns.Single().Values[243]!.Value, range.Actual, 1e-9);
        Assert.Null(range.Points);

        // Somebody who looks at a graph wants to know it at every point.
        var whole = (await sweep.MeasureAsync(await sweep.PrepareAsync(Guid.Empty, null, [], Token), Token).LastAsync(Token)).Result!;
        var points = whole.Limits.Exceeded.Single().Ranges.Single().Points!;
        Assert.Equal(2, points.Count);
        Assert.Equal(whole.Columns.Single(column => column.Name == "P(Q5)").Values[242]!.Value, points[0].Actual, 1e-9);
        Assert.Equal(new(range.Actual, range.Allowed), points[1]);
    }

    [Fact]
    public async Task Other_limits_make_a_sweep_old_and_another_source_for_them_does_not()
    {
        var design = Limit(Circuits.Of("R1 resistor 1k A GND").SetSource("A", 5), "R1", Of(LimitKind.Power, 0.25));
        async Task<string> InputsAsync(Design design)
        {
            var projects = new OneDesign(design);
            return (await new SweepRunner(projects, new OperatingPoint(projects, await NgspiceAsync()), TimeProvider.System)
                .GetSetupAsync(Guid.Empty, null, [], Token)).Inputs;
        }

        var before = await InputsAsync(design);

        Assert.NotEqual(before, await InputsAsync(Limit(design, "R1", Of(LimitKind.Power, 0.5))));
        Assert.Equal(before, await InputsAsync(design.SetLimits("R1", new("R1", null, "Vishay", [], new("Another", null), [Of(LimitKind.Power, 0.25)]))));
    }
}
