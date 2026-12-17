using Manhattan.Domain.Designs;
using Manhattan.Domain.Simulation;

namespace Manhattan.Domain.Tests.Simulation;

public sealed class TransientSetupTests
{
    private static readonly Design Filter = Design.Empty
        .AddPart(new("R1", "resistor") { Value = "1k", Nets = Nets("IN", "OUT") })
        .AddPart(new("C1", "capacitor") { Value = "1uF", Nets = Nets("OUT", "GND") })
        .AddPart(new("L1", "inductor") { Value = "1mH", Nets = Nets("OUT", "GND") })
        .AddPart(new("I1", "current-source") { Value = "1mA", Nets = Nets("GND", "OUT") })
        .SetSource("IN", 0);

    /// <summary>The pulse of the first sketch: 5 V up and down, 20 µs.</summary>
    private static readonly PulseWave Pulse = new(-5, 5, Rise: 200e-9, Fall: 200e-9, Width: 9.8e-6, Period: 20e-6, Delay: 5e-6);

    private static Dictionary<string, string> Nets(params string[] nets) => nets.Index().ToDictionary(net => $"{net.Index + 1}", net => net.Item);

    private static TransientSetup On(Waveform? waveform, ExcitationKind kind = ExcitationKind.Voltage, string subject = "IN") =>
        new([new(kind, subject, waveform)]);

    private static TransientTime TimeOf(TransientSetup setup) => Filter.SetTransient(setup).Bench.Transient!.TimeOf(Filter.SetTransient(setup))!;

    [Theory]
    [InlineData(0, -5)]
    [InlineData(5e-6, -5)]
    [InlineData(5.1e-6, 0)]
    [InlineData(5.2e-6, 5)]
    [InlineData(15e-6, 5)]
    [InlineData(15.1e-6, 0)]
    [InlineData(16e-6, -5)]
    [InlineData(25.05e-6, -2.5)]
    public void A_pulse_goes_up_after_its_delay_and_again_every_period(double seconds, double volts) =>
        Assert.Equal(volts, Pulse.At(seconds), 1e-9);

    [Fact]
    public void Every_kind_of_signal_has_its_own_formula()
    {
        var sine = new SineWave(1, 2, 1000, Phase: 90, Delay: 1e-3);
        Assert.Equal([3, 3, 1, -1], new[] { 0, 1e-3, 1.25e-3, 1.5e-3 }.Select(t => Math.Round(sine.At(t), 9)));

        // Above the middle for 30% of a period, from halfway one edge to halfway the other.
        var square = new SquareWave(0, 4, 1000, Rise: 1e-5, Fall: 2e-5, DutyCycle: 30);
        Assert.Equal([0, 2, 4, 2, 0, 2], new[] { 0, 5e-6, 1e-4, 3.05e-4, 9e-4, 1.005e-3 }.Select(t => Math.Round(square.At(t), 9)));

        var triangle = new TriangleWave(-1, 1, 1000, Symmetry: 25);
        Assert.Equal([-1, 0, 1, 0, -1], new[] { 0, 1.25e-4, 2.5e-4, 6.25e-4, 1e-3 }.Select(t => Math.Round(triangle.At(t), 5)));

        var step = new StepWave(1, 3, Rise: 1e-6, Delay: 1e-3);
        Assert.Equal([1, 1, 2, 3, 3], new[] { 0, 1e-3, 1.0005e-3, 1.1e-3, 100 }.Select(t => Math.Round(step.At(t), 9)));
    }

    [Fact]
    public void From_rest_a_source_first_goes_to_the_first_level()
    {
        var signal = new Signal(ExcitationKind.Voltage, "IN", Pulse);

        Assert.Equal([1, -2, -5, 5], new[] { 0, 100e-9, 200e-9, 10e-6 }.Select(t => Math.Round(signal.ValueAt(t, rest: 1, StartPoint.Rest), 9)));
        Assert.Equal(-5, signal.ValueAt(0, rest: 1, StartPoint.FirstLevel));
        Assert.Equal(1, (signal with { Waveform = null }).ValueAt(1, rest: 1, StartPoint.FirstLevel));
    }

    [Fact]
    public void What_is_not_chosen_follows_from_the_signals()
    {
        Assert.Equal(new(0, 65e-6, 10e-9), TimeOf(On(Pulse)));
        Assert.Equal(new(0, 3e-3, 3e-6), TimeOf(On(new SineWave(0, 1, 1000))));
        Assert.Equal(new(1e-3, 2e-3, 1e-6), TimeOf(On(new SineWave(0, 1, 1000)) with { Start = 1e-3, Stop = 2e-3 }));
        Assert.Equal(6500, TimeOf(On(Pulse)).Steps);

        // Nothing repeats, so nothing says how long to measure. That is no reason to refuse it yet.
        var step = Filter.SetTransient(On(new StepWave(0, 1, 1e-6)));
        Assert.Null(step.Bench.Transient!.TimeOf(step));
    }

    [Fact]
    public void Short_edges_in_a_long_time_do_not_make_more_steps_than_is_reasonable() =>
        Assert.Equal(50_000, TimeOf(On(new SquareWave(0, 5, 50, 10e-9, 10e-9))).Steps);

    [Fact]
    public void The_closest_look_that_a_trace_needs_is_that_of_all()
    {
        var setup = On(new SineWave(0, 1, 1000)) with { Traces = new(new(SweepKind.SignalFrequency, "IN"), 1000, 10_000, 3000) };
        var design = Filter.SetTransient(setup);

        Assert.Equal(new(0, 3e-3, 500e-9), setup.TimeOf(design));
        Assert.Equal([1000, 4000, 7000, 10_000], setup.Over(design).Select(trace => ((SineWave)trace.Bench.Transient!.Signals[0].Waveform!).Hertz));
        Assert.Equal([design], (setup with { HasTraces = false }).Over(design));
    }

    [Fact]
    public void A_sweep_can_change_every_thing_of_a_signal()
    {
        Waveform Changed(SweepKind kind, decimal value, Waveform waveform) =>
            new SweepParameter(kind, "IN").Set(Filter.SetTransient(On(waveform) with { Stop = 1, MaxStep = 1e-5 }), value).Bench.Transient!.Signals[0].Waveform!;
        var slow = new PulseWave(0, 4, 1e-3, 2e-3, 0.01, 0.1);

        // Around the same middle.
        Assert.Equal(slow with { Low = 1, High = 3 }, Changed(SweepKind.SignalVoltage, 1, slow));
        Assert.Equal(slow with { Period = 0.05 }, Changed(SweepKind.SignalFrequency, 20, slow));
        Assert.Equal(slow with { Rise = 3e-3, Fall = 3e-3 }, Changed(SweepKind.SignalEdge, 0.003m, slow));
        Assert.Equal(slow with { Width = 0.02 }, Changed(SweepKind.SignalWidth, 0.02m, slow));
        Assert.Equal(slow with { Delay = 0.02 }, Changed(SweepKind.SignalDelay, 0.02m, slow));
        Assert.Equal(new StepWave(1, 3, 1e-3), Changed(SweepKind.SignalVoltage, 2, new StepWave(1, 9, 1e-3)));

        Refused("nothing for \"IN edge time\"", () => Changed(SweepKind.SignalEdge, 1, new SineWave(0, 1, 10)));
        Refused("does not fit", () => Changed(SweepKind.SignalWidth, 1, slow));
        Refused("no signal on IN", () => Changed(SweepKind.SignalCurrent, 1, slow));
    }

    [Fact]
    public void Refuses_what_the_simulator_would_make_something_else_of()
    {
        void Wrong(string because, Waveform waveform) => Refused(because, () => Filter.SetTransient(On(waveform)));

        Wrong("rise time of the signal on IN has to be above 0", Pulse with { Rise = 0 });
        Wrong("fall time", Pulse with { Fall = 0 });
        Wrong("width", Pulse with { Width = 0 });
        Wrong("does not fit in its period", Pulse with { Period = 5e-6 });
        Wrong("rise time", new SquareWave(0, 1, 1000, 0, 1e-6));
        Wrong("fall time", new SquareWave(0, 1, 1000, 1e-6, 0));
        Wrong("do not fit", new SquareWave(0, 1, 1000, Rise: 50e-6, Fall: 160e-6, DutyCycle: 10));
        Wrong("duty cycle", new SquareWave(0, 1, 1000, 1e-6, 1e-6, DutyCycle: 100));
        Wrong("symmetry", new TriangleWave(0, 1, 1000, Symmetry: 0));
        Wrong("frequency", new SineWave(0, 1, 0));
        Wrong("amplitude", new SineWave(0, 0, 1000));
        Wrong("phase", new SineWave(0, 1, 1000, Phase: 400));
        Wrong("delay", new SineWave(0, 1, 1000, Delay: -1));
        Wrong("needs levels", new StepWave(0, double.NaN, 1));
    }

    [Fact]
    public void Refuses_a_time_in_which_nothing_can_be_seen()
    {
        var sine = On(new SineWave(0, 1, 1000));
        void Wrong(string because, TransientSetup setup) => Refused(because, () => Filter.SetTransient(setup));

        Wrong("Start is 0 or later", sine with { Start = -1 });
        Wrong("later than Start", sine with { Start = 2, Stop = 1 });
        Wrong("before Stop, which is at 0.003 s", sine with { Start = 2 });
        Wrong("above 0", sine with { MaxStep = 0 });
        Wrong("at least 20 in a period. Make Max step at most 5E-05 s", sine with { MaxStep = 1e-4 });
        Wrong("at least 3,000,000 steps", sine with { MaxStep = 1e-9 });
        Wrong("for 41 traces", sine with { MaxStep = 5e-8, Traces = new(new(SweepKind.Temperature), 0, 40, 1) });
    }

    [Fact]
    public void A_signal_is_on_a_source_that_is_there_and_only_once()
    {
        Refused("There are IN, I1", () => Filter.SetTransient(On(Pulse, subject: "OUT")));
        Refused("two signals", () => Filter.SetTransient(new([new(ExcitationKind.Voltage, "IN", Pulse), new(ExcitationKind.Voltage, "IN", null)])));

        var both = Filter.SetTransient(new([new(ExcitationKind.Voltage, "IN", Pulse), new(ExcitationKind.Current, "I1", new SineWave(0, 1e-3, 1000))]));
        Assert.Equal(2, both.Bench.Transient!.Signals.Length);
    }

    [Fact]
    public void A_signal_or_an_inductor_does_nothing_at_rest()
    {
        var pulsed = Filter.SetTransient(On(Pulse));

        Refused("transient analysis", () => pulsed.SetSweep(new(new(new(SweepKind.SignalVoltage, "IN"), 1, 2, 1), null)));
        Refused("frequency response", () => pulsed.SetSweep(new(new(new(SweepKind.Inductance, "L1"), 1, 2, 1), null)));
        Refused("transient analysis", () => pulsed.SetAc(new(new(1, 10, 10), null, new(new(SweepKind.SignalVoltage, "IN"), 1, 2, 1))));
        Assert.Equal("2", new SweepParameter(SweepKind.Inductance, "L1").Set(pulsed, 2).Parts["L1"].Value);
    }

    [Fact]
    public void Renaming_a_part_renames_it_in_everything_that_is_measured()
    {
        var bench = Filter
            .SetTransient(On(new SineWave(0, 1e-3, 1000), ExcitationKind.Current, "I1") with { Traces = new(new(SweepKind.SignalCurrent, "I1"), 1, 2, 1) })
            .SetTransientChannels([new("I(I1)")])
            .RenamePart("I1", "IIN").Bench;

        Assert.Equal("IIN", bench.Transient!.Signals[0].Subject);
        Assert.Equal("IIN", bench.Transient.Traces!.Parameter.Subject);
        Assert.Equal([new Channel("I(IIN)")], bench.TransientChannels!.Value);
    }

    private static void Refused(string because, Func<object> change) =>
        Assert.Contains(because, Assert.Throws<DomainException>(change).Message, StringComparison.Ordinal);
}
