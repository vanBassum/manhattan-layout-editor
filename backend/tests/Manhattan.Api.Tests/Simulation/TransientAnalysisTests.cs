using Manhattan.Application.Designs;
using Manhattan.Application.Drawings;
using Manhattan.Application.Simulation;
using Manhattan.Domain;
using Manhattan.Domain.Designs;
using Manhattan.Domain.Schematics;
using Manhattan.Domain.Simulation;
using Manhattan.Infrastructure.Simulation;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.Logging.Abstractions;

namespace Manhattan.Api.Tests.Simulation;

/// <summary>What a measurement over the time gives, on top of the checks of <see cref="TransientReferenceTests"/>.</summary>
public sealed class TransientAnalysisTests(NgspiceFixture ngspice)
{
    private static readonly PulseWave Pulse = new(-5, 5, 200e-9, 200e-9, 9.8e-6, 20e-6, 5e-6);

    private static readonly Design Filter = Circuits.Of("R1 resistor 1k IN OUT", "C1 capacitor 1nF OUT GND").SetSource("IN", 0);

    private static CancellationToken Token => TestContext.Current.CancellationToken;

    private static Signal On(string net, Waveform? waveform) => new(ExcitationKind.Voltage, net, waveform);

    private static TransientSetup With(params Signal[] signals) => new([.. signals]);

    private async Task<ICircuitSimulator> NgspiceAsync()
    {
        var settings = (await ngspice.SettingsAsync()).ToDictionary(setting => setting.Key, setting => (string?)setting.Value);
        return new NgspiceEngine(new ConfigurationBuilder().AddInMemoryCollection(settings).Build(), NullLogger<NgspiceEngine>.Instance);
    }

    private async Task<TransientAnalysis> AnalysisOfAsync(Design design, ICircuitSimulator? simulator = null) =>
        new(new OneDesign(design), simulator ?? await NgspiceAsync(), TimeProvider.System);

    private async Task<TransientResult> MeasureAsync(Design design, TransientWindow? window = null, ICircuitSimulator? simulator = null)
    {
        var analysis = await AnalysisOfAsync(design, simulator);
        return (await analysis.MeasureAsync(await analysis.PrepareAsync(Guid.Empty, null, [], window, false, Token), Token).LastAsync(Token)).Result!;
    }

    private async Task<TransientSetupView> SetupOfAsync(Design design) =>
        await (await AnalysisOfAsync(design)).GetSetupAsync(Guid.Empty, null, [], Token);

    [Fact]
    public async Task Says_what_to_choose_before_anything_can_be_measured()
    {
        var empty = await SetupOfAsync(Filter);
        Assert.Equal("Choose a signal first, for IN.", empty.Problem);
        Assert.Null(empty.Time);

        var step = await SetupOfAsync(Filter.SetTransient(With(On("IN", new StepWave(0, 1, 1e-8)))));
        Assert.Equal(TransientSetup.WithoutStop, step.Problem);

        var pulse = await SetupOfAsync(Filter.SetTransient(With(On("IN", Pulse))));
        Assert.Null(pulse.Problem);
        Assert.Equal(new TransientTime(0, 65e-6, 1e-8), pulse.Time);
        Assert.Equal(["IN.Voltage", "OUT"], pulse.Channels.Select(channel => channel.Reading));
    }

    [Fact]
    public async Task Every_signal_that_is_offered_can_be_used_and_looks_like_the_one_before()
    {
        var design = Circuits.Of("R1 resistor 1k IN OUT", "I1 current-source 2mA OUT GND").SetSource("IN", 3);
        for (var round = 0; round < 2; round++)
        {
            foreach (var source in (await SetupOfAsync(design)).Sources)
            {
                Assert.Equal(source.Kind == ExcitationKind.Voltage ? 3 : 0.002, source.Rest);
                Assert.Equal(5, source.Waveforms.Select(wave => wave.GetType()).Distinct().Count());
                Assert.All(source.Waveforms, wave => design.SetTransient(With(new Signal(source.Kind, source.Subject, wave.ToWaveform()))));
            }

            design = design.SetTransient(With(On("IN", Pulse)));
        }

        var like = (await SetupOfAsync(design)).Sources[0].Waveforms;
        Assert.Equal(new SineData { Offset = 0, Amplitude = 5, Hertz = 50_000, Delay = 5e-6 }, like[0]);
        Assert.Equal(WaveformData.Of(Pulse), like[1]);
        Assert.Equal(new SquareData { Low = -5, High = 5, Hertz = 50_000, Rise = 200e-9, Fall = 200e-9, Delay = 5e-6 }, like[2]);
    }

    [Fact]
    public async Task Every_parameter_that_is_offered_can_be_swept()
    {
        var design = Circuits.Of("R1 resistor 1k IN A", "L1 inductor 1mH A OUT", "C1 capacitor 1nF OUT GND").SetSource("IN", 0);
        foreach (Waveform wave in new Waveform[] { Pulse, new SineWave(0, 1, 1e3), new StepWave(0, 1, 1e-8) })
        {
            var setup = With(On("IN", wave)) with { Stop = 1e-3 };
            var options = (await SetupOfAsync(design.SetTransient(setup))).Options;

            Assert.Contains(options, option => option.Kind == SweepKind.SignalVoltage);
            Assert.Contains(options, option => option is { Kind: SweepKind.Inductance, Subject: "L1" });
            Assert.All(options.Where(option => option.Parameter.IsOfSignal), option =>
                design.SetTransient(setup with { Traces = new(option.Parameter, option.From, option.To, option.TraceStep) }));
        }
    }

    [Fact]
    public async Task A_sweep_that_is_off_does_not_stop_a_measurement_when_its_part_is_gone()
    {
        var off = With(On("IN", Pulse)) with { Traces = new(new(SweepKind.Resistance, "R7"), 1, 2, 1), HasTraces = false };
        var design = Circuits.Of("R1 resistor 1k IN OUT", "C1 capacitor 1nF OUT GND", "R7 resistor 1k OUT GND")
            .SetSource("IN", 0).SetTransient(off).RemoveParts(["R7"]);

        Assert.Null((await SetupOfAsync(design)).Problem);
        Assert.Empty((await MeasureAsync(design)).Failed);
    }

    [Fact]
    public async Task A_preview_has_every_corner_and_goes_from_rest_to_the_first_level()
    {
        var setup = await SetupOfAsync(Filter.SetSource("IN", 1).SetTransient(With(On("IN", Pulse))));

        var preview = setup.Previews[0]!;
        Assert.Equal(200e-9, preview.ShortestEdge);
        double ValueAt(double seconds) => preview.Values[preview.Seconds.Index().MinBy(at => Math.Abs(at.Item - seconds)).Index];
        Assert.Equal((1, -5, -5, 5, 5, -5), (ValueAt(0), ValueAt(200e-9), ValueAt(5e-6), ValueAt(5.2e-6), ValueAt(15e-6), ValueAt(15.2e-6)));
    }

    [Fact]
    public async Task A_current_supply_can_have_a_signal_in_a_circuit_without_ground()
    {
        var design = Circuits.Of("R1 resistor 1k B E").SetSupply(new("IB", SupplyKind.Current, 0, "B", "E"))
            .SetTransient(With(new Signal(ExcitationKind.Current, "IB", new SineWave(1e-3, 1e-3, 1e3))))
            .SetTransientChannels([new("IB.Current"), new("IB.Voltage")]);

        var curves = (await MeasureAsync(design)).Curves[0].Curves;

        Assert.Equal(2e-3, curves[0].Max!.Value, 1e-5);
        Assert.All(curves[0].Values.Zip(curves[1].Values), at => Assert.Equal(1000 * at.First!.Value, at.Second!.Value, 1e-6));
    }

    [Fact]
    public async Task Two_sources_can_have_a_signal_at_the_same_time()
    {
        var design = Circuits.Of("R1 resistor 1k A OUT", "R2 resistor 1k B OUT", "I1 current-source 1mA OUT GND").SetSource("A", 0).SetSource("B", 0)
            .SetTransient(new(
                [
                    On("A", new SineWave(0, 2, 1e3)),
                    On("B", new SquareWave(0, 4, 2e3, 1e-6, 1e-6)),
                    new(ExcitationKind.Current, "I1", new TriangleWave(0, 0.002, 1e3)),
                ],
                From: StartPoint.FirstLevel));

        var result = await MeasureAsync(design);

        Assert.Equal(["A.Voltage", "B.Voltage", "I(I1)", "OUT"], result.Readings.Select(reading => reading.Reading));
        var curves = result.Curves[0].Curves;
        Assert.All(Enumerable.Range(0, result.Curves[0].Seconds.Count), k => Assert.Equal(
            ((curves[0].Values[k] + curves[1].Values[k]) / 2 - (500 * curves[2].Values[k])).GetValueOrDefault(), curves[3].Values[k].GetValueOrDefault(), 1e-6));
    }

    [Fact]
    public async Task Every_trace_is_the_same_as_when_it_is_measured_alone_and_has_its_own_steps()
    {
        var setup = With(On("IN", Pulse));
        var design = Filter.SetTransient(setup with { Traces = new(new(SweepKind.SignalEdge, "IN"), 100e-9m, 300e-9m, 100e-9m) });

        var result = await MeasureAsync(design);

        Assert.Empty(result.Failed);
        Assert.NotEqual(result.Curves[0].Steps, result.Curves[2].Steps);
        foreach (var (k, edge) in new[] { 100e-9, 200e-9, 300e-9 }.Index())
        {
            var alone = await MeasureAsync(Filter.SetTransient(With(On("IN", Pulse with { Rise = edge, Fall = edge })) with { MaxStep = result.Time.MaxStep }));
            Assert.Equal(alone.Curves[0].Seconds, result.Curves[k].Seconds);
            Assert.Equal(alone.Curves[0].Curves[1].Values, result.Curves[k].Curves[1].Values);
            Assert.Equal(alone.Curves[0].Curves[1].Accuracy, result.Curves[k].Curves[1].Accuracy);
        }
    }

    [Fact]
    public async Task A_trace_that_cannot_be_measured_leaves_the_others_alone()
    {
        var design = Circuits.CandidateP.SetTransient(
            With(On("VIN", Pulse)) with { Stop = 10e-6, MaxStep = 20e-9, Traces = new(new(SweepKind.Temperature), 25, 75, 50) });

        var result = await MeasureAsync(design);

        Assert.Equal(1, Assert.Single(result.Failed).Trace);
        Assert.Empty(result.Curves[1].Curves);
        Assert.True(result.Curves[0].Curves[1].Max!.Value > 4);
    }

    [Fact]
    public async Task A_short_peak_in_a_long_measurement_is_always_there_and_every_step_of_it_can_be_seen()
    {
        // 100 ns in 20 ms, and more steps than anybody can look at.
        var design = Filter.SetTransient(
            With(On("IN", new PulseWave(0, 5, 10e-9, 10e-9, 80e-9, 50e-3, 7.3e-3))) with { Stop = 20e-3, MaxStep = 200e-9, IsVerified = false });

        var result = await MeasureAsync(design);

        var trace = Assert.Single(result.Curves);
        Assert.True(trace.IsSummary);
        Assert.True(trace.Steps > 100_000);
        Assert.InRange(trace.Seconds.Count, 5000, 20_000);
        Assert.Equal(5, trace.Curves[0].Values.Max());
        Assert.Equal(5, trace.Curves[0].Max!.Value);
        Assert.InRange(trace.Curves[0].Max!.Seconds, 7.3e-3, 7.3002e-3);
        Assert.Contains(trace.Curves[1].Max!.Value, trace.Curves[1].Values.OfType<double>());
        Assert.Null(trace.NotVerified);
        Assert.Null(trace.Curves[0].Accuracy);

        var part = (await MeasureAsync(design, new(7.2999e-3, 7.3005e-3, result.Inputs))).Curves[0];
        Assert.False(part.IsSummary);
        Assert.Equal(part.Steps, part.Seconds.Count);
        Assert.True(part.Seconds[0] <= 7.2999e-3 && part.Seconds[1] > 7.2999e-3 && part.Seconds[^1] >= 7.3005e-3 && part.Seconds[^2] < 7.3005e-3);
        Assert.Equal(trace.Curves[1].Max, part.Curves[1].Max);

        var changed = await Assert.ThrowsAsync<DomainException>(() => MeasureAsync(design.SetValue("R1", "2k"), new(0, 1e-3, result.Inputs)));
        Assert.Contains("Run the measurement again", changed.Message, StringComparison.Ordinal);
    }

    [Fact]
    public async Task Who_reads_numbers_gets_a_few_hundred_and_can_ask_for_a_part()
    {
        var analysis = await AnalysisOfAsync(Filter.SetTransient(With(On("IN", Pulse))));

        var all = await analysis.MeasureAsync(Guid.Empty, null, [], null, null, Token);
        var part = await analysis.MeasureAsync(Guid.Empty, null, [], 5e-6, 5.5e-6, Token);

        Assert.InRange(all.Curves[0].Seconds.Count, 50, 220);
        Assert.True(all.Curves[0].Steps > 6000);
        Assert.NotNull(all.Curves[0].Curves[1].Accuracy);
        Assert.False(part.Curves[0].IsSummary);
        Assert.InRange(part.Curves[0].Seconds[^1], 5.5e-6, 5.52e-6);
    }

    [Fact]
    public async Task Every_curve_is_measured_as_on_an_oscilloscope_from_every_step()
    {
        var analysis = await AnalysisOfAsync(Filter.SetTransient(With(On("IN", Pulse))));

        var few = (await analysis.MeasureAsync(Guid.Empty, null, [], null, null, Token)).Curves[0].Curves;
        var all = (await MeasureAsync(Filter.SetTransient(With(On("IN", Pulse))))).Curves[0].Curves;

        Assert.Equal(all.Select(curve => curve.Measurements), few.Select(curve => curve.Measurements));
        var (source, output) = (all[0].Measurements!, all[1].Measurements!);
        Assert.Equal(160e-9, source.Rise!.Value, 1e-12);
        Assert.Equal(50_000, output.Hertz!.Value, 1);

        // Of 1k and 1 nF, from 10% to 90%.
        Assert.Equal(Math.Log(9) * 1e-6, output.Rise!.Value, 10e-9);
        Assert.Equal((45e-6, 65e-6), (Math.Round(output.From, 9), Math.Round(output.To, 9)));
    }

    [Fact]
    public async Task A_start_leaves_out_what_came_before_and_changes_nothing_else()
    {
        var setup = With(On("IN", Pulse)) with { MaxStep = 20e-9 };
        var all = (await MeasureAsync(Filter.SetTransient(setup))).Curves[0];

        var late = (await MeasureAsync(Filter.SetTransient(setup with { Start = 30e-6 }))).Curves[0];

        var first = all.Seconds.Index().First(at => at.Item >= 30e-6 * (1 - 1e-9)).Index;
        Assert.Equal(all.Seconds.Skip(first), late.Seconds);
        Assert.Equal(all.Curves[1].Values.Skip(first), late.Curves[1].Values);
    }

    [Fact]
    public async Task An_error_that_is_large_or_unknown_is_said()
    {
        var resonance = Circuits.Of("R1 resistor 10 IN A", "L1 inductor 1mH A OUT", "C1 capacitor 1nF OUT GND").SetSource("IN", 0);
        var setup = With(On("IN", new StepWave(0, 1, 100e-9, 1e-6))) with { Stop = 50e-6, MaxStep = 100e-9 };

        var curve = (await MeasureAsync(resonance.SetTransient(setup))).Curves[0].Curves[1];
        Assert.StartsWith("The error is about 23", Assert.Single(curve.Warnings), StringComparison.Ordinal);

        var alone = (await MeasureAsync(resonance.SetTransient(setup), simulator: new OnlyOnce(await NgspiceAsync()))).Curves[0];
        Assert.Equal("With smaller steps it did not come to the end.", alone.NotVerified);
        Assert.Null(alone.Curves[1].Accuracy);
        Assert.NotNull(alone.Curves[1].Max);
    }

    [Fact]
    public async Task A_moment_can_be_seen_in_the_whole_circuit_with_the_steps_around_it()
    {
        // The second pins are above each other, with a wire between them.
        var design = Design.Empty
            .AddPart(new("R1", "resistor") { Value = "1k", Position = new(0, 0), Nets = new Dictionary<string, string> { ["1"] = "IN", ["2"] = "OUT" } })
            .AddPart(new("C1", "capacitor") { Value = "1nF", Position = new(1, 10), Nets = new Dictionary<string, string> { ["1"] = "GND", ["2"] = "OUT" } })
            .SetWires(Wire.Along([new(2, 0), new(2, 10)]))
            .SetSource("IN", 0)
            .SetTransient(With(On("IN", Pulse)) with { Stop = 45e-6, MaxStep = 10e-9 });
        var analysis = await AnalysisOfAsync(design);
        var result = await MeasureAsync(design);
        var trace = result.Curves[0];
        var moment = trace.Seconds.Index().First(at => at.Item > 5.4e-6);

        var film = await analysis.FilmAsync(Guid.Empty, null, [], new(moment.Item, null, 5e-6, 25e-6, result.Inputs), Token);

        Assert.Equal(moment.Item, film.Seconds[film.Frame]);
        Assert.InRange(film.Seconds.Count, 100, 501);
        Assert.All(film.Seconds, at => Assert.Contains(at, trace.Seconds));
        Assert.Equal(5e-6, film.From, 1e-8);
        Assert.Equal(25e-6, film.To, 1e-8);

        var output = film.Readings.Single(reading => reading.Name == "OUT");
        Assert.Equal(trace.Curves[1].Values[moment.Index], output.Values[film.Frame]);
        Assert.Equal(output.Values[film.Frame], film.Things.Single(thing => thing.Name == "OUT").Readings[0].Value);
        Assert.Contains(output.Max, output.Values);
        Assert.Contains(output.Max, output.Shape!.Values);

        // Over a whole period it is as long high as it is low.
        Assert.Equal(0, film.Readings.Single(reading => reading.Name == "IN").Mean!.Value, 1e-6);

        // It flows to the capacitor and back, and the arrow points the way that is above 0.
        var current = Assert.Single(film.Currents)!;
        var through = film.Readings.Single(reading => reading.Name == "I(R1)").Values;
        Assert.True(current.Max() > 5e-3 && current.Min() < -5e-3);
        Assert.All(current.Zip(through), pair => Assert.Equal(Math.Abs(pair.Second!.Value), Math.Abs(pair.First), 1e-9));
        var arrow = film.Drawing.Items.OfType<DrawnPath>().Single(item => item.Layer == Layer.Currents).Lines[0];
        Assert.Equal(Math.Sign(current[film.Frame]), Math.Sign(arrow[1][1] - arrow[0][1]));
        Assert.Equal(Math.Abs(current[film.Frame]), film.Stretches[0].Amps);

        foreach (var other in new[] { new TransientPoint(5.4321e-6, null, 0, 1, "other"), new(1, null, 0, 1, result.Inputs), new(1e-6, 3, 0, 1, result.Inputs) })
        {
            await Assert.ThrowsAsync<DomainException>(() => analysis.FilmAsync(Guid.Empty, null, [], other, Token));
        }
    }

    /// <summary>A simulator that cannot do it with smaller steps.</summary>
    private sealed class OnlyOnce(ICircuitSimulator simulator) : FakeSimulator
    {
        public override async Task<IReadOnlyList<TransientAnswer>> SolveTransientAsync(
            IReadOnlyList<DrivenCircuit> circuits, TransientRequest request, CancellationToken cancellationToken) => request.Only is null
                ? await simulator.SolveTransientAsync(circuits, request, cancellationToken)
                : [.. circuits.Select(_ => new TransientAnswer(null, "With smaller steps it did not come to the end."))];
    }
}
