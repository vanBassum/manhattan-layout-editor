using System.Numerics;
using Manhattan.Application.Simulation;
using Manhattan.Domain;
using Manhattan.Domain.Designs;
using Manhattan.Domain.Simulation;
using Manhattan.Infrastructure.Simulation;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.Logging.Abstractions;

namespace Manhattan.Api.Tests.Simulation;

/// <summary>The answer to small signals of circuits of which it is known, with the real simulator and every check on it.</summary>
public sealed class AcAnalysisTests(NgspiceFixture ngspice)
{
    private static readonly Excitation In = new(ExcitationKind.Voltage, "IN");

    private static readonly Design LowPass = Circuits.Of("R1 resistor 1k IN OUT", "C1 capacitor 159nF OUT GND").SetSource("IN", 0);
    private const double LowPassHertz = 1 / (2 * Math.PI * 1e3 * 159e-9);

    private static CancellationToken Token => TestContext.Current.CancellationToken;

    private async Task<ICircuitSimulator> NgspiceAsync()
    {
        var settings = (await ngspice.SettingsAsync()).ToDictionary(setting => setting.Key, setting => (string?)setting.Value);
        return new NgspiceEngine(new ConfigurationBuilder().AddInMemoryCollection(settings).Build(), NullLogger<NgspiceEngine>.Instance);
    }

    /// <summary>With all digits, and after every check.</summary>
    private async Task<(AcResponse Response, AcMeasurement Measured)> AskAsync(
        Design design, FrequencyRange range, string reading, string? reference = "IN", Excitation? excitation = null)
    {
        var circuit = new Circuit(design);
        Assert.Empty(circuit.Gaps);
        var answer = Assert.Single(await (await NgspiceAsync()).SolveAcAsync([circuit], excitation ?? In, range, Tolerances.AtRest, Token));
        var measured = AcMeasurement.Of(circuit, excitation ?? In, range, answer);
        Assert.Null(measured.Problem);
        return (AcResponse.Of(
            new(circuit, excitation ?? In, measured.Solution!.Waves), new(circuit, excitation ?? In, measured.Solution.Beside), reading, reference), measured);
    }

    private async Task<AcResult> MeasureAsync(Design design, CutoffReference? cutoff = null, ICircuitSimulator? simulator = null)
    {
        var analysis = new AcAnalysis(new OneDesign(design), simulator ?? await NgspiceAsync(), TimeProvider.System);
        return (await analysis.MeasureAsync(await analysis.PrepareAsync(Guid.Empty, null, [], Token), cutoff, Token).LastAsync(Token)).Result!;
    }

    /// <param name="expected">The ratio at an angular frequency, in rad/s.</param>
    /// <param name="delay">In s, at an angular frequency. Null when the formula is not worth it.</param>
    private static void AssertFollows(AcResponse response, FrequencyRange range, Func<double, Complex> expected, Func<double, double>? delay = null)
    {
        foreach (var (k, hertz) in range.Values.Index())
        {
            var omega = 2 * Math.PI * hertz;
            var ratio = expected(omega);
            Near(ratio.Magnitude, response.Magnitude[k], 1e-9);
            Assert.Equal(20 * Math.Log10(ratio.Magnitude), response.Gain![k]!.Value, 1e-8);
            Assert.Equal(0, Math.IEEERemainder(response.Phase[k]!.Value - (ratio.Phase * 180 / Math.PI), 360), 1e-7);
            if (delay is not null)
            {
                Near(delay(omega), response.GroupDelay[k], 1e-3);
            }
        }
    }

    private static void Near(double expected, double? actual, double part) =>
        Assert.InRange(actual!.Value, expected - (Math.Abs(expected) * part), expected + (Math.Abs(expected) * part));

    [Fact]
    public async Task A_current_supply_gives_an_impedance_in_a_circuit_without_ground()
    {
        var range = new FrequencyRange(10, 1e5, 5);
        var design = Circuits.Of("R1 resistor 1k B E", "C1 capacitor 159nF B E")
            .SetSupply(new("I1", SupplyKind.Current, 1e-3, "B", "E"));

        var (response, _) = await AskAsync(design, range, "I1.Voltage", "I1.Current", new(ExcitationKind.Current, "I1"));

        foreach (var (k, hertz) in range.Values.Index())
        {
            Near(1000 / new Complex(1, hertz / LowPassHertz).Magnitude, response.Magnitude[k], 1e-6);
        }
    }

    [Fact]
    public async Task A_divider_is_the_same_at_every_frequency()
    {
        var range = new FrequencyRange(1, 1e6, 10);

        var (response, _) = await AskAsync(
            Circuits.Of("R1 resistor 3k IN OUT", "R2 resistor 1k OUT GND", "C1 capacitor 1uF IN GND").SetSource("IN", 5), range, "OUT");

        AssertFollows(response, range, _ => 0.25);
        Assert.All(response.GroupDelay, delay => Assert.Equal(0, delay!.Value, 1e-9));
    }

    [Fact]
    public async Task A_sweep_that_is_off_does_not_stop_a_measurement_when_its_part_is_gone()
    {
        var off = new AcSetup(new(10, 1e3, 10), In, new(new(SweepKind.Resistance, "R7"), 1, 2, 1), HasTraces: false);
        var design = Circuits.Of("R1 resistor 1k IN OUT", "C1 capacitor 159nF OUT GND", "R7 resistor 1k OUT GND")
            .SetSource("IN", 0).SetAc(off).RemoveParts(["R7"]);

        Assert.Empty((await MeasureAsync(design)).Failed);
    }

    [Fact]
    public async Task A_low_pass_follows_its_formula()
    {
        var range = new FrequencyRange(10, 1e6, 100);
        const double tau = 1e3 * 159e-9;

        var (response, _) = await AskAsync(LowPass, range, "OUT");

        AssertFollows(response, range, w => 1 / new Complex(1, w * tau), w => tau / (1 + (w * w * tau * tau)));
    }

    [Fact]
    public async Task A_high_pass_follows_its_formula()
    {
        var range = new FrequencyRange(10, 1e6, 100);
        const double tau = 1e3 * 159e-9;

        var (response, _) = await AskAsync(
            Circuits.Of("C1 capacitor 159nF IN OUT", "R1 resistor 1k OUT GND").SetSource("IN", 0), range, "OUT");

        AssertFollows(response, range, w => new Complex(0, w * tau) / new Complex(1, w * tau), w => tau / (1 + (w * w * tau * tau)));
    }

    [Theory]
    [InlineData(100)]
    [InlineData(1)]
    public async Task A_resonance_follows_its_formula(double ohms)
    {
        // 1 mH and 100 nF: √(L/C) is 100 Ω, so Q is 100 divided by the resistance.
        var range = new FrequencyRange(1e3, 1e5, 100);
        const double henries = 1e-3, farads = 100e-9;

        var (response, _) = await AskAsync(
            Circuits.Of($"R1 resistor {ohms} IN A", "L1 inductor 1mH A OUT", "C1 capacitor 100nF OUT GND").SetSource("IN", 0), range, "OUT");

        AssertFollows(
            response,
            range,
            w => 1 / new Complex(1 - (w * w * henries * farads), w * ohms * farads),
            w =>
            {
                double real = 1 - (w * w * henries * farads), imaginary = w * ohms * farads;
                return ((real * ohms * farads) + (imaginary * 2 * w * henries * farads)) / ((real * real) + (imaginary * imaginary));
            });
        Assert.InRange(response.UnwrappedPhase[^1]!.Value, -180, -170);
        Assert.Equal(ohms == 1, response.LargestTurn!.Warning is not null);
    }

    [Fact]
    public async Task The_phase_of_three_stages_goes_on_below_minus_180_degrees()
    {
        const double ohms = 1e3, farads = 100e-9;
        var turn = Math.Sqrt(6) / (2 * Math.PI * ohms * farads);
        var range = new FrequencyRange(turn / 1e4, turn * 1e4, 50);

        var (response, _) = await AskAsync(
            Circuits.Of(
                "R1 resistor 1k IN A", "C1 capacitor 100nF A GND", "R2 resistor 1k A B", "C2 capacitor 100nF B GND", "R3 resistor 1k B OUT",
                "C3 capacitor 100nF OUT GND").SetSource("IN", 0),
            range,
            "OUT");

        AssertFollows(response, range, w =>
        {
            var x = w * ohms * farads;
            return 1 / new Complex(1 - (5 * x * x), (6 * x) - (x * x * x));
        });
        Assert.Equal(1.0 / 29, response.Magnitude[200]!.Value, 1e-9);
        Assert.Equal(-180, response.UnwrappedPhase[200]!.Value, 1e-6);
        Assert.Equal(-270, response.UnwrappedPhase[^1]!.Value, 0.1);
        Assert.InRange(response.Phase[^1]!.Value, 89, 91);
    }

    [Fact]
    public async Task A_small_current_of_a_transistor_is_not_its_direct_current()
    {
        var design = Circuits.Of("RC resistor 1k V C", "Q1 npn-cbe X C B GND", "RB resistor 100k IN B")
            .SetSource("V", 12).SetSource("IN", 5).SetEnvironment(new(27)).WithModel("X", ".model X NPN(IS=1e-14 BF=100)");

        var (gain, measured) = await AskAsync(design, new(1, 1e3, 1), "Ic(Q1)", "Ib(Q1)");
        var (output, _) = await AskAsync(design, new(1, 1e3, 1), "C");
        var (steepness, _) = await AskAsync(design, new(1, 1e3, 1), "Ic(Q1)", "Vbe(Q1)");

        // Without the Early effect and capacitances it follows from the operating point.
        var amps = measured.AtRest!.Solution!.TransistorAmps["Q1"];
        const double thermalVolts = 25.8649e-3; // kT/q at 27 °C
        Near(100, gain.Magnitude[0], 1e-6);
        Near(amps.Collector / thermalVolts, steepness.Magnitude[0], 1e-4);
        Assert.Null(steepness.Gain);
        Near(1e3 * 100 / (100e3 + (100 * thermalVolts / amps.Collector)), output.Magnitude[0], 1e-4);
        Assert.Equal(180, Math.Abs(output.Phase[0]!.Value), 1e-6);
    }

    [Fact]
    public async Task A_voltage_divided_by_a_current_is_an_impedance()
    {
        var range = new FrequencyRange(10, 1e5, 10);

        var (response, _) = await AskAsync(
            Circuits.Of("I1 current-source 1mA GND OUT", "R1 resistor 1k OUT GND", "C1 capacitor 159nF OUT GND"),
            range, "OUT", "I(I1)", new(ExcitationKind.Current, "I1", Amplitude: 1e-3, Phase: 45));

        Assert.Null(response.Gain);
        Assert.All(range.Values.Index(), point =>
            Near((1e3 / new Complex(1, 2 * Math.PI * point.Item * 1e3 * 159e-9)).Magnitude, response.Magnitude[point.Index], 1e-9));
    }

    [Fact]
    public async Task A_ratio_does_not_depend_on_the_signal_and_the_operating_point_neither()
    {
        var design = Circuits.OutputStage;
        var range = new FrequencyRange(1, 1e8, 10);

        var (one, measured) = await AskAsync(design, range, "VOUT", "VIN", new(ExcitationKind.Voltage, "VIN"));
        var (other, _) = await AskAsync(design, range, "VOUT", "VIN", new(ExcitationKind.Voltage, "VIN", Amplitude: 1e-3, Phase: 30));

        Assert.All(one.Magnitude.Zip(other.Magnitude), pair => Near(pair.First!.Value, pair.Second, 1e-10));
        Assert.All(one.Phase.Zip(other.Phase), pair => Assert.Equal(pair.First!.Value, pair.Second!.Value, 1e-8));

        var atRest = Assert.Single(await (await NgspiceAsync()).SolveAsync([new Circuit(design)], Tolerances.AtRest, Token)).Solution!;
        Assert.All(atRest.Volts, net => Assert.Equal(net.Value, measured.AtRest!.Solution!.Volts[net.Key], 1e-9));
    }

    [Fact]
    public async Task A_linear_circuit_does_not_depend_on_its_supply()
    {
        var range = new FrequencyRange(10, 1e5, 10);

        var (low, _) = await AskAsync(LowPass.SetSource("IN", 0), range, "OUT");
        var (high, _) = await AskAsync(LowPass.SetSource("IN", 100), range, "OUT");

        Assert.Equal(low.Magnitude, high.Magnitude);
        Assert.Equal(low.Phase, high.Phase);
    }

    [Fact]
    public async Task A_net_without_a_signal_has_no_phase()
    {
        var (response, _) = await AskAsync(Circuits.OutputStage, new(1, 1e6, 5), "V+", "VIN", new(ExcitationKind.Voltage, "VIN"));

        Assert.All(response.Phase, Assert.Null);
        Assert.All(response.Gain!, Assert.Null);
    }

    [Fact]
    public async Task Every_trace_is_what_it_is_by_itself()
    {
        Design Set(Design design, string? value = null) => (value is null ? design : design.SetValue("C1", value))
            .SetAc(new(
                new(1, 1e6, 20),
                new(ExcitationKind.Voltage, "VIN"),
                value is null ? new(new(SweepKind.Capacitance, "C1"), 0.000001m, 0.000003m, 0.000001m) : null))
            .SetAcChannels([new("VOUT", "VIN", AcQuantity.Gain), new("Ic(Q5)", null, AcQuantity.Magnitude)]);

        var together = await MeasureAsync(Set(Circuits.OutputStage));

        Assert.Equal([0.000001m, 0.000002m, 0.000003m], together.Traces!.Values);
        Assert.Empty(together.Failed);
        foreach (var (k, value) in new[] { "1uF", "2uF", "3uF" }.Index())
        {
            var alone = await MeasureAsync(Set(Circuits.OutputStage, value));
            Assert.Equal(alone.Responses.Select(response => response.Traces[0].Magnitude), together.Responses.Select(response => response.Traces[k].Magnitude));
            Assert.Equal(alone.Responses[0].Traces[0].GroupDelay, together.Responses[0].Traces[k].GroupDelay);
        }
    }

    [Fact]
    public async Task A_trace_for_which_a_model_does_not_hold_does_not_take_the_others_along()
    {
        var design = Circuits.OutputStage
            .SetAc(new(new(1, 1e6, 10), new(ExcitationKind.Voltage, "VIN"), new(new(SweepKind.Temperature), 20, 60, 40)));

        var result = await MeasureAsync(design);

        Assert.Contains("gave no number", Assert.Single(result.Failed, failed => failed.Trace == 1).Reason, StringComparison.Ordinal);
        Assert.NotNull(result.Responses[0].Traces[0].Magnitude);
        Assert.Null(result.Responses[0].Traces[1].Magnitude);
    }

    /// <summary>
    /// Against a netlist of ngspice that was written by hand, without anything of this application. That in turn gives the same
    /// gain and phase as a sine of 5 mV in a transient analysis, at 1 kHz, 1 MHz and 10 MHz.
    /// </summary>
    [Fact]
    public async Task An_output_stage_that_conducts_has_the_bandwidth_of_an_independent_calculation()
    {
        var design = Circuits.CandidateP.SetAc(new(new(0.01, 1e9, 50), new(ExcitationKind.Voltage, "VIN")));

        var result = await MeasureAsync(design, new() { Hertz = 1e3 });

        var curves = Assert.Single(Assert.Single(result.Responses, response => response.Reading == "VOUT").Traces);
        double? At(IReadOnlyList<double?>? curve, double hertz) => curve![result.Frequencies.Index().MinBy(at => Math.Abs(Math.Log(at.Item / hertz))).Index];
        foreach (var (hertz, gain, phase) in new[]
        {
            (1e3, -0.6219369, 0.00577149), (1e6, -0.6190871, -0.4229940), (1e7, -0.6281073, -4.230365), (1e8, -3.595326, -41.46820), (1e9, -14.53237, -52.37677),
        })
        {
            Assert.Equal(gain, At(curves.Gain, hertz)!.Value, 1e-5);
            Assert.Equal(phase, At(curves.Phase, hertz)!.Value, 1e-4);
        }

        Assert.Collection(curves.Cutoff!.Points, low => Near(0.0968082, low, 1e-3), high => Near(1.006219e8, high, 1e-3));
    }

    [Fact]
    public async Task Finds_where_the_gain_is_3_dB_less()
    {
        var design = LowPass.SetAc(new(new(10, 1e6, 100), In));

        var result = await MeasureAsync(design, new() { Hertz = 10 });
        var curves = result.Responses[0].Traces[0];

        Assert.Equal(LowPassHertz, Assert.Single(curves.Cutoff!.Points), LowPassHertz * 2e-4);
        Assert.Equal(["No −3 dB point below 10 Hz: at 10 Hz the gain is only 0 dB lower."], curves.Cutoff.Notes);
        Assert.Equal(10, result.Cutoff!.Hertz);
        Assert.Null(curves.CutoffProblem);
        Assert.Empty(curves.Warnings);
        Assert.Null((await MeasureAsync(design)).Responses[0].Traces[0].Cutoff);
        Assert.Contains("1 Hz was not measured", (await MeasureAsync(design, new() { Hertz = 1 })).Responses[0].Traces[0].CutoffProblem, StringComparison.Ordinal);
    }

    [Fact]
    public async Task Refuses_what_cannot_be_measured_before_it_starts()
    {
        async Task Refused(string because, Design design) =>
            Assert.Contains(because, (await Assert.ThrowsAsync<DomainException>(() => MeasureAsync(design, simulator: new Unreachable()))).Message, StringComparison.Ordinal);
        var chosen = LowPass.SetAc(new(new(10, 1e6, 10), In));

        await Refused("Choose where the signal comes in. There are IN.", LowPass);
        await Refused("no voltage supply \"IN\"", chosen.RemoveSupply("IN"));
        await Refused("no reading \"NOWHERE\"", chosen.SetAcChannels([new("NOWHERE", "IN", AcQuantity.Gain)]));
        await Refused("no gain in dB", chosen.SetAcChannels([new("OUT", "I(R1)", AcQuantity.Gain)]));
        await Refused("has no value", chosen.SetValue("R1", ""));
    }

    [Theory]
    [InlineData("stopped halfway")]
    [InlineData("do not add up")]
    [InlineData("gave no number")]
    [InlineData("does not have its signal")]
    public async Task An_answer_that_is_wrong_is_no_answer(string problem)
    {
        var simulator = new Tampered(await NgspiceAsync(), waves => problem switch
        {
            "stopped halfway" => waves with { Hertz = [.. waves.Hertz.Take(20)] },
            "do not add up" => With(waves, "OUT", 1.001),
            "gave no number" => With(waves, "OUT", double.NaN),
            _ => With(waves, "IN", 1.001),
        });

        var result = await MeasureAsync(LowPass.SetAc(new(new(10, 1e6, 10), In)), simulator: simulator);

        Assert.Contains(problem, Assert.Single(result.Failed).Reason, StringComparison.Ordinal);
        Assert.Null(result.Responses[0].Traces[0].Magnitude);

        // Only at one frequency.
        static AcWaves With(AcWaves waves, string net, double factor) => waves with
        {
            Volts = waves.Volts.ToDictionary(
                volts => volts.Key, volts => volts.Key == net ? [.. volts.Value.Select((value, k) => k == 7 ? value * factor : value)] : volts.Value),
        };
    }

    private sealed class Unreachable : FakeSimulator;

    private sealed class Tampered(ICircuitSimulator simulator, Func<AcWaves, AcWaves> change) : FakeSimulator
    {
        public override async Task<IReadOnlyList<AcAnswer>> SolveAcAsync(
            IReadOnlyList<Circuit> circuits, Excitation excitation, FrequencyRange frequencies, Tolerances tolerances, CancellationToken cancellationToken) =>
        [
            .. (await simulator.SolveAcAsync(circuits, excitation, frequencies, tolerances, cancellationToken))
                .Select(answer => answer with { Solution = answer.Solution! with { Waves = change(answer.Solution.Waves) } }),
        ];
    }
}
