using Manhattan.Application.Simulation;
using Manhattan.Domain.Simulation;

namespace Manhattan.Api.Tests.Simulation;

/// <summary>What an oscilloscope measures, of curves of which every answer is known.</summary>
public sealed class WaveMeasurementsTests
{
    private const double Millisecond = 1e-3;

    /// <summary>Like those of a simulator: not equally long.</summary>
    private static double[] StepsTo(double end, int count = 20_000) =>
        [.. Enumerable.Range(0, count + 1).Select(k => end * (k + (0.3 * Math.Sin(k))) / count).Select(time => Math.Clamp(time, 0, end))];

    private static WaveMeasurements Measure(Func<double, double> curve, double end, double? cycle = null, double error = 1e-6)
    {
        var seconds = StepsTo(end);
        return WaveMeasurements.Of(seconds, [.. seconds.Select(time => (double?)curve(time))], cycle, error)!;
    }

    private static void Near(double expected, double? actual, double part = 2e-3) =>
        Assert.Equal(expected, actual!.Value, Math.Max(1e-9, Math.Abs(expected) * part));

    [Fact]
    public void A_sine_has_no_level_that_it_can_go_over()
    {
        var sine = Measure(new SineWave(1, 2, 1000).At, 5.3 * Millisecond, Millisecond);

        Near(4, sine.PeakToPeak);
        Near(1, sine.Mean);
        Near(Math.Sqrt(1 + 2), sine.Rms);
        Near(1000, sine.Hertz);
        Near(Millisecond, sine.Period);
        Near(50, sine.DutyCycle);
        Near(2 * Math.Asin(0.8) / (2 * Math.PI * 1000), sine.Rise);
        Near(sine.Rise!.Value, sine.Fall);
        Assert.Null(sine.Overshoot);
        Assert.Null(sine.Undershoot);
    }

    [Fact]
    public void A_pulse_has_a_duty_cycle_and_an_edge_of_its_own_at_each_side()
    {
        var pulse = Measure(new SquareWave(-2, 8, 1000, Rise: 20e-6, Fall: 50e-6, DutyCycle: 30).At, 4 * Millisecond, Millisecond);

        Near(10, pulse.PeakToPeak);
        Near(1, pulse.Mean);
        Near(30, pulse.DutyCycle);
        Near(16e-6, pulse.Rise);
        Near(40e-6, pulse.Fall);
        Assert.Equal(0, pulse.Overshoot!.Value, 1e-3);
        Assert.Equal(0, pulse.Undershoot!.Value, 1e-3);
    }

    [Fact]
    public void What_goes_past_a_level_and_comes_back_is_overshoot_and_does_not_move_the_level()
    {
        // At every edge it goes 25% too far, and then rings until it is settled.
        double Ringing(double time)
        {
            var (half, since) = ((int)(time / (Millisecond / 2)), time % (Millisecond / 2));
            var left = Math.Exp(-since / 20e-6) * Math.Cos(2 * Math.PI * since / 28.8539e-6);
            return half % 2 == 0 ? 5 - (5 * left) : 5 * left;
        }

        var wave = Measure(Ringing, 4 * Millisecond, Millisecond);

        var tooFar = 100 * Enumerable.Range(0, 5000).Max(k => -Math.Exp(-k * 1e-8 / 20e-6) * Math.Cos(2 * Math.PI * k * 1e-8 / 28.8539e-6));
        Near(tooFar, wave.Overshoot, 0.01);
        Near(tooFar, wave.Undershoot, 0.01);
        Near(1000, wave.Hertz);
    }

    [Fact]
    public void A_step_has_one_edge_and_no_frequency()
    {
        var step = Measure(new StepWave(0, 4, Rise: 10e-6, Delay: 1e-4).At, Millisecond);

        Near(8e-6, step.Rise);
        Assert.Equal((null, null, null, null), (step.Fall, step.Hertz, step.Period, step.DutyCycle));
        Assert.Equal((0, Millisecond), (step.From, step.To));
    }

    [Fact]
    public void The_average_is_of_the_last_period_and_the_peaks_are_of_everything()
    {
        var settling = Measure(time => new SineWave(0, 1, 1000).At(time) + (time < Millisecond ? 10 : 0), 4.4 * Millisecond, Millisecond);

        Near(12, settling.PeakToPeak, 0.01);
        Assert.Equal(0, settling.Mean, 1e-3);
        Near(1 / Math.Sqrt(2), settling.Rms);
        Near(3.4 * Millisecond, settling.From);
    }

    [Fact]
    public void Nothing_is_said_that_would_not_mean_anything()
    {
        var still = Measure(_ => 12, Millisecond);
        Assert.Equal((0, 12, 12), (still.PeakToPeak, still.Mean, still.Rms));
        Assert.Equal((null, null, null), (still.Hertz, still.Rise, still.Overshoot));

        // Not more than what the calculation can be wrong.
        Assert.Null(Measure(time => 12 + (1e-5 * Math.Sin(1e5 * time)), Millisecond, error: 1e-5).Hertz);

        // Periods that become shorter and shorter.
        Assert.Null(Measure(time => Math.Sin(2 * Math.PI * 1e7 * time * time), Millisecond).Hertz);

        Assert.Null(WaveMeasurements.Of([0, 1, 2], [1, null, 2], null, 0));
    }
}
