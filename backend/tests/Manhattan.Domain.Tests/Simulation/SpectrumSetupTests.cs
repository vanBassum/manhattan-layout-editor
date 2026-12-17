using Manhattan.Domain.Designs;
using Manhattan.Domain.Simulation;

namespace Manhattan.Domain.Tests.Simulation;

public sealed class SpectrumSetupTests
{
    private static SineWave Sine(double hertz, double delay = 0) => new(0, 1, hertz, Delay: delay);

    /// <param name="step">In s. Null for 200 in a period of the fastest signal.</param>
    private static (SpectrumStretch? Stretch, SpectrumProblem? Problem) StretchOf(
        SpectrumSetup spectrum, double stop, double start = 0, double? step = null, params Waveform[] waves)
    {
        var setup = new TransientSetup([.. waves.Select((wave, k) => new Signal(ExcitationKind.Voltage, $"N{k}", wave))], start, stop, step);
        var time = new TransientTime(start, stop, step ?? (waves.Min(wave => wave.Cycle) ?? stop) / 200);
        return spectrum.StretchOf(new(new(Design.Empty), setup.Signals, StartPoint.Rest), setup, time);
    }

    private static void AssertIs(double from, double to, int? periods, SpectrumStretch? stretch)
    {
        Assert.NotNull(stretch);
        Assert.Equal((from, to, periods), (Math.Round(stretch.From, 9), Math.Round(stretch.To, 9), stretch.Periods));
    }

    [Fact]
    public void By_itself_it_is_at_most_20_periods_and_leaves_out_the_first_third()
    {
        AssertIs(10e-3, 30e-3, 20, StretchOf(new(), 30e-3, waves: Sine(1000)).Stretch);
        AssertIs(80e-3, 100e-3, 20, StretchOf(new(), 100e-3, waves: Sine(1000)).Stretch);
        AssertIs(5e-3, 15e-3, 10, StretchOf(new(), 15e-3, waves: Sine(1000)).Stretch);
        AssertIs(1e-3, 5e-3, 4, StretchOf(new(), 5e-3, waves: Sine(1000)).Stretch);
        Assert.Equal(10_000, StretchOf(new(), 30e-3, waves: Sine(1000)).Stretch!.UpTo, 1e-6);
    }

    [Fact]
    public void Nothing_is_used_from_before_Start_or_before_the_signal_begins()
    {
        AssertIs(10e-3, 15e-3, 5, StretchOf(new(), 15e-3, start: 10e-3, waves: Sine(1000)).Stretch);
        AssertIs(20e-3, 30e-3, 10, StretchOf(new(), 30e-3, waves: Sine(1000, delay: 15e-3)).Stretch);
    }

    [Fact]
    public void Two_signals_have_the_period_in_which_both_repeat()
    {
        var stretch = StretchOf(new(), 30e-3, waves: [Sine(20_000), Sine(19_000)]).Stretch!;

        AssertIs(10e-3, 30e-3, 20, stretch);
        Assert.Equal([19_000, 20_000], stretch.Tones.Select(tone => Math.Round(tone, 6)));
        Assert.Equal(200_000, stretch.UpTo, 1e-3);
        Assert.Contains("repeat together", StretchOf(new(), 3e-3, waves: [Sine(20_000), Sine(19_000)]).Problem!.Message, StringComparison.Ordinal);
    }

    [Fact]
    public void A_step_is_over_before_it_and_without_a_signal_that_repeats_there_are_no_periods()
    {
        AssertIs(10e-3, 30e-3, 20, StretchOf(new(), 30e-3, waves: [Sine(1000), new StepWave(0, 1, 1e-6)]).Stretch);
        AssertIs(10e-3, 30e-3, null, StretchOf(new(), 30e-3, step: 1e-5, waves: new StepWave(0, 1, 1e-6)).Stretch);
    }

    [Fact]
    public void What_somebody_chooses_is_what_it_is()
    {
        var stretch = StretchOf(new(Periods: 5, EndsAt: 12e-3, UpTo: 3000, SpectrumWindow.Hann), 30e-3, waves: Sine(1000)).Stretch!;

        AssertIs(7e-3, 12e-3, 5, stretch);
        Assert.Equal((3000, SpectrumWindow.Hann), (stretch.UpTo, stretch.Window));
        Assert.Equal(200, stretch.Spacing, 1e-6);
    }

    [Theory]
    [InlineData(null, 3e-3, 30e-3)]
    [InlineData(40, 30e-3, 60e-3)]
    public void What_does_not_fit_says_which_stop_does(int? periods, double stop, double enough)
    {
        var problem = StretchOf(new(periods), stop, waves: Sine(1000)).Problem!;

        Assert.Equal(enough, problem.Stop);
        Assert.NotNull(StretchOf(new(periods), problem.Stop!.Value, waves: Sine(1000)).Stretch);
    }

    [Fact]
    public void An_end_after_the_measurement_and_a_frequency_too_high_for_the_steps_say_what_is_needed()
    {
        Assert.Equal(40e-3, StretchOf(new(EndsAt: 40e-3), 30e-3, waves: Sine(1000)).Problem!.Stop);

        var problem = StretchOf(new(UpTo: 30_000), 30e-3, waves: Sine(1000)).Problem!;
        Assert.Equal(1.66e-6, problem.MaxStep);
        Assert.NotNull(StretchOf(new(UpTo: 30_000), 30e-3, step: problem.MaxStep, waves: Sine(1000)).Stretch);
    }

    [Fact]
    public void A_stop_that_takes_too_many_steps_is_not_offered() =>
        Assert.Null(StretchOf(new(), 3e-3, step: 10e-9, waves: Sine(1000)).Problem!.Stop);

    [Fact]
    public void What_can_never_be_right_is_refused()
    {
        Assert.Throws<DomainException>(() => new SpectrumSetup(Periods: 3).Check());
        Assert.Throws<DomainException>(() => new SpectrumSetup(EndsAt: 0).Check());
        Assert.Throws<DomainException>(() => new SpectrumSetup(UpTo: double.NaN).Check());
        new SpectrumSetup(4, 1e-3, 1000, SpectrumWindow.Rectangular).Check();
    }
}
