using Manhattan.Application.Simulation;
using Manhattan.Domain.Designs;
using Manhattan.Domain.Simulation;
using Manhattan.Infrastructure.Simulation;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.Logging.Abstractions;

namespace Manhattan.Api.Tests.Simulation;

/// <summary>
/// What circuits do over the time of which it is known, with the real simulator and every check on it. Nothing is worth
/// looking at as long as one of these fails.
/// </summary>
public sealed class TransientReferenceTests(NgspiceFixture ngspice)
{
    private const double Edge = 10e-9;

    private static CancellationToken Token => TestContext.Current.CancellationToken;

    private async Task<ICircuitSimulator> NgspiceAsync()
    {
        var settings = (await ngspice.SettingsAsync()).ToDictionary(setting => setting.Key, setting => (string?)setting.Value);
        return new NgspiceEngine(new ConfigurationBuilder().AddInMemoryCollection(settings).Build(), NullLogger<NgspiceEngine>.Instance);
    }

    private static Design With(Design design, TransientSetup setup) => design.SetTransient(setup);

    private static Design With(Design design, Waveform waveform, double? stop = null, double? step = null, string net = "IN") =>
        With(design, new([new(ExcitationKind.Voltage, net, waveform)], Stop: stop, MaxStep: step));

    private static TransientRequest RequestOf(Design design, Tolerances? tolerances = null)
    {
        var setup = design.Bench.Transient!;
        var time = setup.TimeOf(design)!;
        return new(time.Stop, time.MaxStep, setup.Method, tolerances ?? Tolerances.OverTime);
    }

    private async Task<TransientMeasurement> AskAsync(Design design, Tolerances? tolerances = null)
    {
        var (driven, request) = (DrivenCircuit.Of(design), RequestOf(design, tolerances));
        Assert.Empty(driven.Circuit.Gaps);
        return TransientMeasurement.Of(driven, request, Assert.Single(await (await NgspiceAsync()).SolveTransientAsync([driven], request, Token)));
    }

    /// <summary>With all digits, and after every check.</summary>
    private async Task<TransientSolution> SolveAsync(Design design)
    {
        var measured = await AskAsync(design);
        Assert.True(measured.Problem is null, $"{measured.Problem} {measured.Balance}");
        return measured.Solution!;
    }

    /// <summary>A step of 1 V at 1 µs is a straight edge, so the answer is how the circuit answers a straight line, twice.</summary>
    private static double EdgeOf(double seconds, double start, Func<double, double> ofRamp)
    {
        var (since, after) = (seconds - start, seconds - start - Edge);
        return ((since > 0 ? ofRamp(since) : 0) - (after > 0 ? ofRamp(after) : 0)) / Edge;
    }

    private static void AssertFollows(TransientSolution solution, double[] curve, Func<double, double> expected, double allowed)
    {
        var worst = solution.Seconds.Index().Select(at => Math.Abs(curve[at.Index] - expected(at.Item))).Max();
        Assert.True(worst <= allowed, $"It is {worst} off, and {allowed} is allowed.");
    }

    [Theory]
    [InlineData("R1 resistor 1k IN OUT", "C1 capacitor 1nF OUT GND")]
    [InlineData("L1 inductor 1mH IN OUT", "R1 resistor 1k OUT GND")]
    public async Task A_filter_of_the_first_order_follows_its_formula(params string[] parts)
    {
        const double tau = 1e-6, start = 1e-6;

        var solution = await SolveAsync(With(Circuits.Of(parts).SetSource("IN", 0), new StepWave(0, 1, Edge, Delay: start), stop: 10e-6));

        AssertFollows(
            solution, solution.Volts["OUT"], t => EdgeOf(t, start, since => since - (tau * (1 - Math.Exp(-since / tau)))), allowed: 1e-3);
    }

    [Theory]
    [InlineData(100, 20e-9)]
    [InlineData(10, 10e-9)]
    public async Task A_resonance_follows_its_formula(double ohms, double step)
    {
        // 1 mH and 1 nF: √(L/C) is 1 kΩ, so Q is 10 and 100.
        const double henries = 1e-3, farads = 1e-9, start = 1e-6;
        var (damping, omega0) = (ohms / (2 * henries), 1 / Math.Sqrt(henries * farads));
        var omega = Math.Sqrt((omega0 * omega0) - (damping * damping));
        double OfRamp(double t) // the answer to a step, added up from 0
        {
            var (decay, c, s) = (Math.Exp(-damping * t), Math.Cos(omega * t), Math.Sin(omega * t));
            return t - (((2 * damping) - (decay * ((2 * damping * c) + (((damping * damping / omega) - omega) * s)))) / (omega0 * omega0));
        }

        var solution = await SolveAsync(With(
            Circuits.Of($"R1 resistor {ohms} IN A", "L1 inductor 1mH A OUT", "C1 capacitor 1nF OUT GND").SetSource("IN", 0),
            new StepWave(0, 1, Edge, Delay: start),
            stop: 50e-6,
            step));

        AssertFollows(solution, solution.Volts["OUT"], t => EdgeOf(t, start, OfRamp), allowed: 1e-3);
        Assert.Equal(1 + Math.Exp(-damping * Math.PI / omega), solution.Volts["OUT"].Max(), 1e-4);
    }

    public static TheoryData<Waveform> Waveforms =>
    [
        new SineWave(1, 2, 1e5, Phase: 40, Delay: 3e-6),
        new PulseWave(-5, 5, 200e-9, 300e-9, 9e-6, 20e-6, 5e-6),
        new SquareWave(0, 5, 1e5, Rise: 50e-9, Fall: 80e-9, DutyCycle: 20),
        new TriangleWave(-1, 3, 1e5, Symmetry: 30),
        new TriangleWave(-1, 3, 1e5, Symmetry: 99),
        new StepWave(4, 1, 1e-7, 1e-6),
    ];

    /// <summary>That a source follows its formula at every step is one of the checks, so it is enough that there is an answer.</summary>
    [Theory]
    [MemberData(nameof(Waveforms))]
    public async Task Every_signal_is_what_its_formula_says(Waveform waveform)
    {
        var design = Circuits.Of("R1 resistor 1k IN OUT", "C1 capacitor 100pF OUT GND", "I1 current-source 1mA GND OUT").SetSource("IN", 0.5);
        var setup = new TransientSetup(
            [new(ExcitationKind.Voltage, "IN", waveform), new(ExcitationKind.Current, "I1", new SineWave(1e-3, 1e-3, 2e5))], Stop: 60e-6);

        var fromRest = await SolveAsync(With(design, setup));
        var fromFirst = await SolveAsync(With(design, setup with { From = StartPoint.FirstLevel }));

        Assert.Equal(0.5, fromRest.Volts["IN"][0], 1e-12);
        Assert.Equal(waveform.First, fromFirst.Volts["IN"][0], 1e-12);
        Assert.Equal(Enumerable.Range(0, 600_000).Max(k => waveform.At(k * 1e-10)), fromRest.Volts["IN"].Max(), 5e-3);
    }

    /// <param name="cycles">How long before it is settled.</param>
    private async Task<(double Gain, double Degrees)> SineThroughAsync(Design design, string from, string to, double volts, double hertz, int cycles, int steps)
    {
        var solution = await SolveAsync(With(
            design, new SineWave(0, volts, hertz), stop: (cycles + 1) / hertz, step: 1 / hertz / steps, net: from));

        // The part of the sine in both, over the last whole period.
        System.Numerics.Complex PartOf(double[] curve)
        {
            var sum = System.Numerics.Complex.Zero;
            var begin = cycles / hertz;
            for (var k = 1; k < curve.Length; k++)
            {
                var (a, b, first) = (solution.Seconds[k - 1], solution.Seconds[k], curve[k - 1]);
                if (b > begin)
                {
                    // The period can begin between two steps.
                    (a, first) = a >= begin ? (a, first) : (begin, first + ((curve[k] - first) * (begin - a) / (b - a)));
                    sum += (b - a) / 2 * ((first * System.Numerics.Complex.Exp(new(0, -2 * Math.PI * hertz * a)))
                        + (curve[k] * System.Numerics.Complex.Exp(new(0, -2 * Math.PI * hertz * b))));
                }
            }

            return sum;
        }

        var ratio = PartOf(solution.Volts[to]) / PartOf(solution.Volts[from]);
        return (ratio.Magnitude, ratio.Phase * 180 / Math.PI);
    }

    [Fact]
    public async Task A_sine_through_a_filter_is_what_the_frequency_response_says()
    {
        var (gain, degrees) = await SineThroughAsync(
            Circuits.Of("R1 resistor 1k IN OUT", "C1 capacitor 1nF OUT GND").SetSource("IN", 0), "IN", "OUT", 1, 2e5, cycles: 5, steps: 500);

        var expected = 1 / new System.Numerics.Complex(1, 2 * Math.PI * 2e5 * 1e-6);
        Assert.Equal(expected.Magnitude, gain, 1e-4);
        Assert.Equal(expected.Phase * 180 / Math.PI, degrees, 0.02);
    }

    [Fact]
    public async Task A_small_sine_through_an_output_stage_has_the_gain_of_the_frequency_response()
    {
        var (gain, degrees) = await SineThroughAsync(Circuits.CandidateP, "VIN", "VOUT", 5e-3, 1e6, cycles: 3, steps: 400);

        Assert.Equal(-0.6190871, 20 * Math.Log10(gain), 0.02);
        Assert.Equal(-0.4229940, degrees, 0.2);
    }

    [Fact]
    public async Task Without_a_signal_every_moment_is_the_operating_point()
    {
        var design = With(Circuits.CandidateP, new([], Stop: 1e-3));
        var atRest = Assert.Single(await (await NgspiceAsync()).SolveAsync([new Circuit(design)], Tolerances.AtRest, Token)).Solution!;

        var solution = await SolveAsync(design);

        Assert.All(solution.Volts, net => Assert.All(net.Value, volts => Assert.Equal(atRest.Volts[net.Key], volts, 1e-4)));
        Assert.All(solution.TransistorAmps, transistor => Assert.All(
            transistor.Value.Collector, amps => Assert.Equal(atRest.TransistorAmps[transistor.Key].Collector, amps, 2e-5)));
    }

    /// <summary>The pulse of 5 V from the proposal, from rest: without that the output would go from 0 to 9.25 V.</summary>
    [Fact]
    public async Task An_output_stage_goes_up_and_down_around_where_it_rests()
    {
        var solution = await SolveAsync(With(Circuits.CandidateP, new PulseWave(-5, 5, 200e-9, 200e-9, 9.8e-6, 20e-6, 5e-6), stop: 20e-6, net: "VIN"));

        double At(double seconds) => solution.Volts["VOUT"][solution.Seconds.Index().MinBy(at => Math.Abs(at.Item - seconds)).Index];
        Assert.Equal(0, solution.Volts["VOUT"][0], 0.02);
        Assert.Equal(-4.64, At(4.5e-6), 0.02);
        Assert.Equal(4.63, At(9e-6), 0.02);
        Assert.Equal(5.10, solution.Volts["VOUT"].Max(), 0.1);
    }

    [Fact]
    public async Task What_the_sources_deliver_is_what_the_parts_use_and_store()
    {
        var design = With(Circuits.CandidateP, new PulseWave(-5, 5, 200e-9, 200e-9, 9.8e-6, 20e-6, 5e-6), stop: 20e-6, net: "VIN");
        var (driven, solution) = (DrivenCircuit.Of(design), await SolveAsync(design));
        var readings = new TransientReadings(driven, solution);

        double EnergyOf(AvailableReading reading)
        {
            var power = readings.CurveOf(reading);
            return Enumerable.Range(1, power.Length - 1).Sum(k => (power[k]!.Value + power[k - 1]!.Value) / 2 * (solution.Seconds[k] - solution.Seconds[k - 1]));
        }

        var energies = TransientReadings.AvailableIn(driven.Circuit).Where(reading => reading.Unit == "W").ToLookup(
            reading => reading.Group is ReadingGroup.Sources or ReadingGroup.CurrentSources, EnergyOf);
        Assert.Equal(energies[true].Sum(), energies[false].Sum(), energies[true].Sum() * 1e-3);
    }

    [Fact]
    public async Task An_output_stage_with_a_bad_load_oscillates()
    {
        var design = With(
            Circuits.CandidateP.RemoveParts(["RL1"])
                .AddPart(new("R90", "resistor") { Value = "100", Nets = new Dictionary<string, string> { ["1"] = "VGEN", ["2"] = "VIN" } })
                .AddPart(new("C90", "capacitor") { Value = "2.2nF", Nets = new Dictionary<string, string> { ["1"] = "VOUT", ["2"] = "GND" } })
                .SetSource("VIN", null).SetSource("VGEN", 0),
            new StepWave(0, 10e-3, Edge, Delay: 1e-6),
            stop: 20e-6,
            step: 5e-9,
            net: "VGEN");

        var solution = await SolveAsync(design);

        // How often it goes through its mean, once it goes on and on.
        var late = solution.Seconds.Index().Where(at => at.Item > 16e-6).Select(at => (at.Item, Volts: solution.Volts["VOUT"][at.Index])).ToList();
        var mean = (late.Max(at => at.Volts) + late.Min(at => at.Volts)) / 2;
        var crossings = late.Zip(late.Skip(1)).Count(pair => pair.First.Volts < mean && pair.Second.Volts >= mean);
        Assert.InRange(crossings / 4e-6, 9e6, 13e6);
        Assert.InRange(late.Max(at => at.Volts) - late.Min(at => at.Volts), 2, 5);
    }

    [Fact]
    public async Task A_trace_in_a_group_is_exactly_what_it_is_by_itself()
    {
        var setup = new TransientSetup([new(ExcitationKind.Voltage, "VIN", new PulseWave(-5, 5, 200e-9, 200e-9, 2e-6, 5e-6, 1e-6))], Stop: 5e-6, MaxStep: 20e-9);
        foreach (var traces in new SweepAxis[]
        {
            new(new(SweepKind.SignalVoltage, "VIN"), 1, 5, 2), new(new(SweepKind.SignalEdge, "VIN"), 1e-7m, 3e-7m, 1e-7m),
            new(new(SweepKind.Temperature), 20, 40, 10), new(new(SweepKind.Capacitance, "C6"), 1e-9m, 3e-9m, 1e-9m),
        })
        {
            var design = With(Circuits.CandidateP, setup with { Traces = traces });
            var request = RequestOf(design);
            DrivenCircuit[] circuits = [.. design.Bench.Transient!.Over(design).Select(DrivenCircuit.Of)];
            var simulator = await NgspiceAsync();

            var together = await simulator.SolveTransientAsync(circuits, request, Token);

            foreach (var (circuit, answer) in circuits.Zip(together))
            {
                var alone = Assert.Single(await simulator.SolveTransientAsync([circuit], request, Token)).Solution!;
                var measured = TransientMeasurement.Of(circuit, request, answer);
                Assert.True(measured.Problem is null, $"{traces} {measured.Problem} {measured.Balance}");
                Assert.Equal(alone.Seconds, answer.Solution!.Seconds);
                Assert.All(alone.Volts, net => Assert.Equal(net.Value, answer.Solution.Volts[net.Key]));
            }
        }
    }

    [Fact]
    public async Task Gear_has_its_own_law_and_passes_it()
    {
        var setup = new TransientSetup(
            [new(ExcitationKind.Voltage, "VIN", new PulseWave(-5, 5, 200e-9, 200e-9, 2e-6, 5e-6, 1e-6))], Stop: 5e-6, Method: IntegrationMethod.Gear);

        Assert.NotEmpty((await SolveAsync(With(Circuits.CandidateP, setup))).Seconds);
        Assert.NotEmpty((await SolveAsync(With(
            Circuits.Of("R1 resistor 100 IN A", "L1 inductor 1mH A OUT", "C1 capacitor 1nF OUT GND").SetSource("IN", 0),
            setup with { Signals = [new(ExcitationKind.Voltage, "IN", new StepWave(0, 1, Edge))], Stop = 50e-6 }))).Seconds);
    }

    [Fact]
    public async Task Every_reading_over_the_time_is_the_same_as_at_that_moment()
    {
        var design = With(
            Circuits.CandidateP.AddPart(new("L9", "inductor") { Value = "1uH", Nets = new Dictionary<string, string> { ["1"] = "VOUT", ["2"] = "X" } })
                .AddPart(new("R91", "resistor") { Value = "100", Nets = new Dictionary<string, string> { ["1"] = "X", ["2"] = "GND" } }),
            new([
                new(ExcitationKind.Voltage, "VIN", new SineWave(0, 5, 1e5)),
                new(ExcitationKind.Current, "I1", new SineWave(2e-3, 1e-3, 1e5))]));
        var (driven, solution) = (DrivenCircuit.Of(design), await SolveAsync(design));
        var curves = TransientReadings.AvailableIn(driven.Circuit).ToDictionary(
            reading => reading.Name, reading => new TransientReadings(driven, solution).CurveOf(reading));

        Assert.True(curves.ContainsKey("I(C6)") && curves.ContainsKey("P(L9)") && curves.ContainsKey("β(Q1)"));
        foreach (var k in new[] { 0, 17, solution.Seconds.Length / 2, solution.Seconds.Length - 1 })
        {
            var things = MeasuredThing.Of(OperatingPointReadings.Of(driven.At(solution.Seconds[k]), solution.At(k)), isOverTime: true)
                .SelectMany(thing => thing.Readings).ToList();
            Assert.Equal(curves.Keys.Order(), things.Select(reading => reading.Name).Order());
            Assert.All(things, reading => Assert.True(
                (curves[reading.Name][k], reading.Value) is (null, null)
                || Math.Abs(curves[reading.Name][k]!.Value - reading.Value!.Value) <= (1e-6 * Math.Abs(reading.Value.Value)) + 1e-12,
                $"{reading.Name} {curves[reading.Name][k]} {reading.Value}"));
        }
    }

    private async Task<(TransientAccuracy Accuracy, TransientSolution Solution)> VerifyAsync(Design design, string net)
    {
        var (driven, request, solution) = (DrivenCircuit.Of(design), RequestOf(design), await SolveAsync(design));
        var stricter = TransientAccuracy.Stricter(request, new HashSet<string> { net });
        var again = Assert.Single(await (await NgspiceAsync()).SolveTransientAsync([driven], stricter, Token)).Solution!;

        // Only what was asked for, as it is a lot more steps.
        Assert.Equal([net, Circuit.Ground], again.Volts.Keys);
        Assert.Empty(again.TransistorAmps);
        static double?[] Some(double[] values) => Array.ConvertAll(values, value => (double?)value);
        return (TransientAccuracy.Of(solution.Seconds, Some(solution.Volts[net]), again.Seconds, Some(again.Volts[net]), least: 1e-5)!, solution);
    }

    [Theory]
    [InlineData(100e-9, true)]
    [InlineData(20e-9, false)]
    public async Task Steps_that_are_too_large_for_a_sharp_resonance_are_noticed(double step, bool isPoor)
    {
        var (accuracy, _) = await VerifyAsync(
            With(
                Circuits.Of("R1 resistor 10 IN A", "L1 inductor 1mH A OUT", "C1 capacitor 1nF OUT GND").SetSource("IN", 0),
                new StepWave(0, 1, 100e-9, Delay: 1e-6),
                stop: 50e-6,
                step),
            "OUT");

        // The real error is 31.6 and 1.27 mV, so it is of the right size and no guarantee.
        Assert.Equal(isPoor, accuracy.IsPoor);
        Assert.InRange(accuracy.Within, isPoor ? 20e-3 : 0.5e-3, isPoor ? 35e-3 : 1.5e-3);
    }

    [Fact]
    public async Task The_error_of_an_output_stage_is_known()
    {
        var (accuracy, solution) = await VerifyAsync(
            With(Circuits.CandidateP, new PulseWave(-5, 5, 200e-9, 200e-9, 9.8e-6, 20e-6, 5e-6), stop: 20e-6, step: 20e-9, net: "VIN"), "VOUT");

        Assert.InRange(accuracy.Within, 1e-3, 50e-3);
        Assert.False(accuracy.IsPoor);
        Assert.All(solution.Volts, net => Assert.Null(NumericRinging.In(solution.Seconds, net.Value, least: 1e-6)));
    }

    [Theory]
    [InlineData(IntegrationMethod.Trapezoidal, true)]
    [InlineData(IntegrationMethod.Gear, false)]
    public async Task An_oscillation_of_the_calculation_itself_is_noticed(IntegrationMethod method, bool rings)
    {
        // A coil with a diode that stops the current: between them nothing holds the voltage.
        var design = With(
            Circuits.Of("L1 inductor 10uH IN A", "D1 diode X O A", "R1 resistor 10 O GND")
                .SetSource("IN", 0).WithModel("X", ".model X D(IS=1e-14 RS=0.1)"),
            new TransientSetup([new(ExcitationKind.Voltage, "IN", new SineWave(0, 10, 100e3))], Stop: 20e-6, MaxStep: 20e-9, Method: method));

        var solution = await SolveAsync(design);

        var found = NumericRinging.In(solution.Seconds, solution.Volts["A"], least: 1e-6);
        Assert.Equal(rings, found is not null);
        Assert.True(found is null or { Size: > 1 });
        Assert.Null(NumericRinging.In(solution.Seconds, solution.Volts["O"], least: 1e-6));
    }

    [Fact]
    public async Task A_simulator_that_gives_up_halfway_says_where_and_when()
    {
        // With the tolerances of a circuit at rest. That was what showed how silently it gives up.
        var measured = await AskAsync(
            With(Circuits.CandidateP, new PulseWave(-5, 5, 200e-9, 200e-9, 9.8e-6, 20e-6, 5e-6), stop: 20e-6, step: 5e-9, net: "VIN"),
            Tolerances.AtRest);

        Assert.Null(measured.Solution);
        Assert.Matches(@"stopped at [\d.]+ µs, before the end at 20 µs\. It found no answer at the (net|base|collector|emitter)", measured.Problem);
    }

    [Fact]
    public async Task A_trace_for_which_a_model_does_not_hold_does_not_take_the_others_along()
    {
        var design = With(
            Circuits.CandidateP,
            new([new(ExcitationKind.Voltage, "VIN", new SineWave(0, 1, 1e5))], Traces: new(new(SweepKind.Temperature), 25, 75, 50)));
        var request = RequestOf(design);
        DrivenCircuit[] circuits = [.. design.Bench.Transient!.Over(design).Select(DrivenCircuit.Of)];

        var measured = circuits.Zip(await (await NgspiceAsync()).SolveTransientAsync(circuits, request, Token))
            .Select(pair => TransientMeasurement.Of(pair.First, request, pair.Second)).ToList();

        Assert.Null(measured[0].Problem);
        Assert.Contains("did not get away from the start", measured[1].Problem, StringComparison.Ordinal);
    }

    [Theory]
    [InlineData("amplitude", "IN does not follow its signal")]
    [InlineData("edge", "IN does not follow its signal")]
    [InlineData("current", "the currents on IN do not add up")]
    [InlineData("capacitor", "C1 does not do what its value says")]
    [InlineData("inductor", "L1 does not do what its value says")]
    [InlineData("number", "gave no number at")]
    [InlineData("end", "stopped at")]
    [InlineData("start", "That is at the start")]
    public async Task An_answer_that_is_wrong_is_no_answer(string what, string problem)
    {
        var design = With(
            Circuits.Of("R1 resistor 1k IN OUT", "C1 capacitor 1nF OUT GND", "L1 inductor 1mH OUT A", "R2 resistor 1k A GND").SetSource("IN", 1),
            new SquareWave(0, 5, 1e5, 1e-6, 1e-6));
        var (driven, request) = (DrivenCircuit.Of(design), RequestOf(design));
        var right = Assert.Single(await (await NgspiceAsync()).SolveTransientAsync([driven], request, Token)).Solution!;
        Assert.Null(TransientMeasurement.Of(driven, request, new(right)).Problem);

        IReadOnlyDictionary<string, double[]> Changed(IReadOnlyDictionary<string, double[]> curves, string name, Func<double, int, double> change) =>
            curves.ToDictionary(curve => curve.Key, curve => curve.Key == name ? [.. curve.Value.Select(change)] : curve.Value);
        var halfway = right.Seconds.Length / 2;
        var wrong = what switch
        {
            "amplitude" => right with { Volts = Changed(right.Volts, "IN", (volts, _) => volts * 1.001) },
            "edge" => right with { Volts = Changed(right.Volts, "IN", (_, k) => driven.Signals[0].ValueAt(right.Seconds[k] + 1e-9, 1, StartPoint.Rest)) },
            "current" => right with { SourceAmps = Changed(right.SourceAmps, "IN", (amps, k) => k == halfway ? amps + 1e-5 : amps) },
            "capacitor" => right with { CapacitorAmps = Changed(right.CapacitorAmps, "C1", (amps, k) => k == halfway ? amps + 1e-5 : amps) },
            "inductor" => right with { Volts = Changed(right.Volts, "A", (volts, k) => k == halfway ? volts + 0.01 : volts) },
            "number" => right with { Volts = Changed(right.Volts, "A", (volts, k) => k == halfway ? double.NaN : volts) },
            "end" => right with { Seconds = right.Seconds[..halfway] },
            _ => right with { InductorAmps = Changed(right.InductorAmps, "L1", (amps, k) => k == 0 ? amps * 1.01 : amps) },
        };

        Assert.Contains(problem, TransientMeasurement.Of(driven, request, new(wrong)).Problem!, StringComparison.Ordinal);
    }
}
