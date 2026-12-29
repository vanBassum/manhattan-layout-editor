using Manhattan.Application.Simulation;
using Manhattan.Domain.Designs;
using Manhattan.Domain.Simulation;
using Manhattan.Infrastructure.Simulation;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.Logging.Abstractions;

namespace Manhattan.Api.Tests.Simulation;

/// <summary>
/// Whatever the viewer offers to sweep is really measured, in every analysis: all values in one go, as the simulator gets
/// them, and each exactly what it is by itself.
/// </summary>
public sealed class OfferedParametersTests(NgspiceFixture ngspice)
{
    /// <summary>Every kind of element that can be in a circuit, and a pulse, which has everything that a signal can have.</summary>
    private static readonly Design Everything = Circuits.Of(
        "R1 resistor 1k IN A", "L1 inductor 1mH A OUT", "C1 capacitor 1nF OUT GND", "RV1 trimmer 10k V+ OUT V-",
        "I1 current-source 1mA GND OUT", "D1 diode X OUT GND", "Q1 npn-cbe Y V+ OUT GND")
        .WithModel("X", ".model X D(IS=1e-14 N=1 CJO=10p)").WithModel("Y", ".model Y NPN(IS=1e-15 BF=100 CJE=10p)")
        .SetSource("V+", 5).SetSource("V-", -5).SetSource("IN", 0).SetTrimmer("RV1", 50)
        .SetSupply(new("I2", SupplyKind.Current, 1e-4, "OUT", "GND", Formula: "S1.Value"))
        .SetSweeper(new("S1", 1e-5, 1e-4, Points: 5, IsLog: false, Quantity: SweepQuantity.Current))
        .SetTransient(new(
            [
                new(ExcitationKind.Voltage, "IN", new PulseWave(0, 0.2, 1e-6, 1e-6, 5e-6, 20e-6, 2e-6)),
                new(ExcitationKind.Current, "I1", new SineWave(0, 1e-4, 50e3)),
            ],
            Stop: 20e-6,
            MaxStep: 200e-9));

    private static readonly FrequencyRange Range = new(1e3, 1e6, 3);

    private static CancellationToken Token => TestContext.Current.CancellationToken;

    private async Task<NgspiceEngine> NgspiceAsync()
    {
        var settings = (await ngspice.SettingsAsync()).ToDictionary(setting => setting.Key, setting => (string?)setting.Value);
        return new(new ConfigurationBuilder().AddInMemoryCollection(settings).Build(), NullLogger<NgspiceEngine>.Instance);
    }

    private static SweepAxis AxisOf(SweepOption option) => new(option.Parameter, option.From, option.To, option.TraceStep);

    /// <summary>The design at every value that is offered.</summary>
    private static IEnumerable<(SweepOption Option, Design[] Designs)> Swept(IEnumerable<SweepOption> options) =>
        options.Select(option => (option, AxisOf(option).Values.Select(value => option.Parameter.Set(Everything, value)).ToArray()));

    /// <param name="solve">Gives what there is to compare, or why there is nothing.</param>
    private static async Task AssertTogetherIsAlone(
        IEnumerable<SweepOption> options, Func<Design[], Task<IReadOnlyList<(string? Problem, object? Values)>>> solve)
    {
        var all = Swept(options).ToList();
        Assert.NotEmpty(all);
        await Task.WhenAll(all.Select(async swept =>
        {
            Assert.True(swept.Designs.Length > 1, $"{swept.Option.Name} has one value.");
            var together = await solve(swept.Designs);
            Assert.All(together, answer => Assert.True(answer.Values is not null, $"{swept.Option.Kind} of {swept.Option.Name}: {answer.Problem}"));

            // The last one comes after all changes.
            Assert.Equal(Assert.Single(await solve([swept.Designs[^1]])).Values, together[^1].Values);
        }));
    }

    [Fact]
    public async Task Everything_to_sweep_at_rest_is_measured()
    {
        var simulator = await NgspiceAsync();
        await AssertTogetherIsAlone(SweepOption.Of(Everything), async designs =>
            [.. (await simulator.SolveAsync([.. designs.Select(design => new Circuit(design))], Tolerances.AtRest, Token))
                .Select(answer => (answer.Problem, (object?)answer.Solution?.Volts))]);
    }

    [Fact]
    public async Task Everything_to_sweep_for_small_signals_is_measured()
    {
        var simulator = await NgspiceAsync();
        var options = SweepOption.OfSmallSignals(Everything);
        Assert.All(options, option => Everything.SetAc(new(Range, new(ExcitationKind.Voltage, "IN"), AxisOf(option))));
        await AssertTogetherIsAlone(options, async designs =>
            [.. (await simulator.SolveAcAsync(
                    [.. designs.Select(design => new Circuit(design))], new(ExcitationKind.Voltage, "IN"), Range, Tolerances.AtRest, Token))
                .Select(answer => (answer.Problem, (object?)answer.Solution?.Waves.Volts))]);
    }

    [Fact]
    public async Task Everything_to_sweep_over_the_time_is_measured()
    {
        var simulator = await NgspiceAsync();
        var request = new TransientRequest(20e-6, 200e-9, IntegrationMethod.Trapezoidal, Tolerances.OverTime);
        var options = SweepOption.OverTime(Everything);
        Assert.All(options, option => Everything.SetTransient(Everything.Bench.Transient! with { Traces = AxisOf(option) }));
        await AssertTogetherIsAlone(options, async designs =>
            [.. (await simulator.SolveTransientAsync([.. designs.Select(DrivenCircuit.Of)], request, Token))
                .Select(answer => (answer.Problem, (object?)answer.Solution?.Volts))]);
    }

    /// <summary>So that a new kind cannot be left out of the tests above.</summary>
    [Fact]
    public void There_is_one_of_every_kind() =>
        Assert.Equal(Enum.GetValues<SweepKind>(), SweepOption.OverTime(Everything).Select(option => option.Kind).Distinct().Order());
}
