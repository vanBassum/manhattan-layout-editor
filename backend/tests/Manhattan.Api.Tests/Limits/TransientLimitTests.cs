using System.Text.Json;
using Manhattan.Api.Tests.Simulation;
using Manhattan.Application.Limits;
using Manhattan.Application.Simulation;
using Manhattan.Domain.Designs;
using Manhattan.Domain.Limits;
using Manhattan.Domain.Simulation;
using Manhattan.Infrastructure.Simulation;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.Logging.Abstractions;

namespace Manhattan.Api.Tests.Limits;

/// <summary>What parts get over the time against what they can take, with the real simulator.</summary>
public sealed class TransientLimitTests(NgspiceFixture ngspice)
{
    private static CancellationToken Token => TestContext.Current.CancellationToken;

    private static Limit Of(LimitKind kind, double max, PulseCondition? pulse = null) =>
        new(kind, max, kind == LimitKind.Power ? new(25, ThermalReference.Ambient, 150) : null, pulse: pulse);

    private static Design Limit(Design design, string part, params Limit[] limits) =>
        design.SetLimits(part, new(part, null, null, [], new("Test", null), limits)).UseLimits([part], part);

    private static Design Drive(Design design, string net, params Waveform[] waves) =>
        design.SetTransient(new([.. waves.Select((wave, k) => new Signal(ExcitationKind.Voltage, k == 0 ? net : $"{net}{k}", wave))]));

    private async Task<TransientAnalysis> AnalysisOfAsync(Design design) => new(
        new OneDesign(design),
        Ngspice(await ngspice.SettingsAsync()),
        TimeProvider.System);

    private static NgspiceEngine Ngspice(IEnumerable<(string Key, string Value)> settings) => new(
        new ConfigurationBuilder().AddInMemoryCollection(settings.ToDictionary(setting => setting.Key, setting => (string?)setting.Value)).Build(),
        NullLogger<NgspiceEngine>.Instance);

    private async Task<TransientResult> MeasureAsync(Design design)
    {
        var analysis = await AnalysisOfAsync(design);
        return (await analysis.MeasureAsync(await analysis.PrepareAsync(Guid.Empty, null, [], null, false, Token), Token).LastAsync(Token)).Result!;
    }

    /// <summary>As measured by hand: at 5 V and 1 kHz each output transistor peaks at 3.9 W, and has 1.42 W on average.</summary>
    [Theory]
    [InlineData(1.25, LimitOutcome.Exceeded)]
    [InlineData(2, LimitOutcome.Unknown)]
    [InlineData(4.5, LimitOutcome.Within)]
    public async Task The_average_decides_whether_an_output_transistor_gets_too_hot(double watts, LimitOutcome outcome)
    {
        var limited = Limit(Drive(Circuits.CandidateP, "VIN", new SineWave(0, 5, 1000)), "Q5", Of(LimitKind.Power, watts));

        var limits = (await MeasureAsync(limited)).Limits!;

        var check = Assert.Single(limits.Exceeded.Concat(limits.Unknown).Concat(limits.Within));
        Assert.Equal(("Q5", "P(Q5)", outcome), (check.Part, check.Reading, check.Outcome));
        Assert.Equal(outcome == LimitOutcome.Exceeded ? 1.42 : 3.9, check.Actual, 0.05);
        if (outcome == LimitOutcome.Exceeded)
        {
            Assert.Equal((1, true), (check.Times, check.IsAverage));
            Assert.Equal(2e-3, check.Stretches.Single().From, 1e-9);
        }
    }

    [Fact]
    public async Task Says_when_a_voltage_is_too_much_in_which_trace()
    {
        // R1 has half of the source.
        var design = Drive(Circuits.Of("R1 resistor 1k A GND", "R2 resistor 1k IN A").SetSource("IN", 0), "IN", new SquareWave(0, 10, 1000, 1e-6, 1e-6));
        design = Limit(design, "R1", Of(LimitKind.Voltage, 8));
        design = design.SetTransient(design.Bench.Transient! with { Traces = new(new(SweepKind.SignalVoltage, "IN"), 5, 15, 5) });

        var check = Assert.Single((await MeasureAsync(design)).Limits!.Exceeded);

        // The last trace goes from -10 to 20 V.
        Assert.Equal((2, 3, 10, 8), (check.Trace, check.Times, check.Actual, check.Allowed));
        Assert.Equal(1e-3, check.Stretches[1].From, 1e-6);
        Assert.Equal(1.5e-3, check.Stretches[1].To, 1e-6);
        Assert.All(check.Stretches, stretch => Assert.All(stretch.Points!.Actual, volts => Assert.True(volts > 8)));
        Assert.Equal(check.Stretches[1].To, check.Stretches[1].Points!.Seconds[^1]);
    }

    [Fact]
    public async Task Two_signals_repeat_when_both_do()
    {
        var design = Circuits.Of("R1 resistor 100 IN IN1", "R2 resistor 1k IN GND").SetSource("IN", 0).SetSource("IN1", 0);
        design = Limit(Drive(design, "IN", new SineWave(0, 10, 3000), new SineWave(0, 10, 2000)), "R1", Of(LimitKind.Power, 0.9));

        // The slowest one fits three times in 1.5 ms, and both together only once.
        Assert.Contains("repeat", (await MeasureAsync(design)).Limits!.Unknown.Single().Reason, StringComparison.Ordinal);

        var limits = (await MeasureAsync(design.SetTransient(design.Bench.Transient! with { Stop = 3e-3 }))).Limits!;

        // 10²/2/100 of each of them, over 1 ms.
        var check = Assert.Single(limits.Exceeded);
        Assert.Equal(1, check.Actual, 1e-3);
        Assert.Equal(1e-3, check.Stretches.Single().To - check.Stretches.Single().From, 1e-9);
    }

    [Fact]
    public async Task A_peak_current_only_counts_over_the_time()
    {
        var design = Limit(
            Circuits.Of("D1 diode X GND A", "R1 resistor 10 IN A").SetSource("IN", 0).WithModel("X", ".model X D(IS=1e-14 N=1)"),
            "D1",
            Of(LimitKind.ForwardCurrent, 0.2), Of(LimitKind.PeakForwardCurrent, 0.4, new(1e-3, 12)));
        var pulsed = Drive(design, "IN", new PulseWave(0, 8, 1e-6, 1e-6, 98e-6, 1e-3));

        var limits = (await MeasureAsync(pulsed)).Limits!;

        Assert.Equal(("I(D1)", LimitKind.PeakForwardCurrent, 3), (limits.Exceeded.Single().Reading, limits.Exceeded.Single().Kind, limits.Exceeded.Single().Times));
        Assert.Equal(LimitKind.ForwardCurrent, limits.Unknown.Single().Kind);

        // At rest it flows all the time.
        var atRest = await new OperatingPoint(new OneDesign(design.SetSource("IN", 8)), Ngspice(await ngspice.SettingsAsync()))
            .MeasureAndDrawAsync(Guid.Empty, null, [], null, Token);
        Assert.Equal((LimitKind.ForwardCurrent, LimitOutcome.Exceeded), (atRest.Checks.Single().Kind, atRest.Checks.Single().Outcome));
    }

    [Fact]
    public async Task Who_reads_it_gets_the_first_stretches_and_no_points()
    {
        var design = Limit(Drive(Circuits.Of("R1 resistor 1k IN GND").SetSource("IN", 0), "IN", new SineWave(0, 10, 1000)), "R1", Of(LimitKind.Voltage, 7));
        design = design.SetTransient(design.Bench.Transient! with { Stop = 20e-3, IsVerified = false });
        var analysis = await AnalysisOfAsync(design);

        var check = (await analysis.MeasureAsync(Guid.Empty, null, [], null, null, Token)).Limits!.Exceeded.Single();

        Assert.Equal((40, 10), (check.Times, check.Stretches.Count));
        Assert.All(check.Stretches, stretch => Assert.Null(stretch.Points));
        Assert.Null((await analysis.MeasureAsync(Guid.Empty, null, [], 0, 1e-3, Token)).Limits);
    }

    [Fact]
    public void The_pulse_of_a_peak_goes_along_with_the_limit()
    {
        var data = JsonSerializer.Deserialize<LimitData>("""{"Kind": 10, "Max": 3, "Pulse": {"Seconds": 0.005, "DutyCycle": 10}}""")!;
        var design = Design.Empty.SetLimits("X", new("X", null, null, [], new("Test", null), [Of(LimitKind.PeakCollectorCurrent, 3, new(0.005, 10))]));

        Assert.Equal(data, LimitsView.Of(1, design).Sets.Single().Set.Limits.Single());
    }
}
