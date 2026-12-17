using Manhattan.Domain.Limits;

namespace Manhattan.Domain.Tests.Limits;

/// <summary>The table of limits over the time: what is within, what is exceeded and what stays unknown.</summary>
public sealed class LimitOverTimeTests
{
    private const double Period = 1e-3;

    private static readonly Limit Voltage = new(LimitKind.Voltage, 10);
    private static readonly Limit Continuous = new(LimitKind.CollectorCurrent, 1);
    private static readonly Limit Power = new(LimitKind.Power, 1, new(25, ThermalReference.Ambient, 150));

    private static Limit Peak(double? seconds = 1e-3, double? dutyCycle = 20) =>
        new(LimitKind.PeakCollectorCurrent, 3, pulse: new(seconds, dutyCycle));

    /// <summary>A course with a pulse at the end of every period. The steps are small at the edges and long elsewhere.</summary>
    private static LoadCourse Pulses(
        double high, double width, double low = 0, int periods = 3, double? cycle = Period, bool isEitherWay = true, double? last = null)
    {
        List<(double Seconds, double Value)> steps = [(0, low)];
        for (var k = 0; k < periods; k++)
        {
            var top = k == periods - 1 ? last ?? high : high;
            var (begin, end) = ((k * Period) + (0.8 * Period) - width, (k * Period) + (0.8 * Period));
            steps.AddRange([(begin, low), (begin + 1e-9, top), (begin + (width / 3), top), (end, top), (end + 1e-9, low), ((k + 1) * Period, low)]);
        }

        return new([.. steps.Select(step => step.Seconds)], [.. steps.Select(step => step.Value)], isEitherWay, 0, cycle);
    }

    [Fact]
    public void One_moment_is_enough_for_a_voltage()
    {
        Assert.Equal(LimitOutcome.Within, Voltage.Judge(Pulses(9.9, 1e-6), 25).Outcome);

        var verdict = Voltage.Judge(Pulses(-12, 1e-6, cycle: null), 25);

        Assert.Equal((LimitOutcome.Exceeded, 12, false), (verdict.Outcome, verdict.Actual, verdict.IsAverage));
        Assert.Equal(3, verdict.Stretches.Count);
        Assert.Equal(1e-6, verdict.Stretches[1].Length, 2e-9);
    }

    [Fact]
    public void Only_the_average_of_a_power_can_be_too_much()
    {
        // 4 W for a tenth and for half of the time.
        var sometimes = Power.Judge(Pulses(4, 0.1e-3), 25);
        Assert.Equal((LimitOutcome.Unknown, 4), (sometimes.Outcome, sometimes.Actual));
        Assert.Contains("400 mW", sometimes.Doubt, StringComparison.Ordinal);
        Assert.Empty(sometimes.Stretches);

        var often = Power.Judge(Pulses(4, 0.5e-3), 25);
        Assert.Equal((LimitOutcome.Exceeded, true), (often.Outcome, often.IsAverage));
        Assert.Equal(2, often.Actual, 1e-3);
        var period = Assert.Single(often.Stretches);
        Assert.Equal((2e-3, 3e-3), (period.From, period.To));

        Assert.Equal(LimitOutcome.Within, Power.Judge(Pulses(0.9, 0.5e-3), 25).Outcome);
    }

    [Fact]
    public void Where_it_is_warmer_less_power_is_allowed_on_average() =>
        Assert.Equal(LimitOutcome.Exceeded, Power.Judge(Pulses(1, 0.7e-3, 0.5), 100).Outcome);

    [Fact]
    public void Without_an_average_a_power_is_never_exceeded()
    {
        Assert.Equal(LimitOutcome.Unknown, Power.Judge(Pulses(4, 0.5e-3, cycle: null), 25).Outcome);

        // The last period is another one than that before it.
        Assert.Equal(LimitOutcome.Unknown, Power.Judge(Pulses(4, 0.5e-3, last: 5), 25).Outcome);
    }

    [Fact]
    public void A_power_for_the_temperature_of_the_case_stays_unknown_below_it()
    {
        var limit = new Limit(LimitKind.Power, 1, new(25, ThermalReference.Case, 150));

        Assert.Contains("case", limit.Judge(Pulses(0.5, 0.5e-3), 25).Doubt, StringComparison.Ordinal);
        Assert.Equal(LimitOutcome.Exceeded, limit.Judge(Pulses(4, 0.5e-3), 25).Outcome);
    }

    [Fact]
    public void A_current_that_goes_back_and_forth_has_no_average()
    {
        // 2 A one way and 2 A the other way, for half of the time each.
        double[] seconds = [0, 1e-9, 0.5e-3, 0.5e-3 + 1e-9, 1e-3, 1e-3 + 1e-9, 1.5e-3, 1.5e-3 + 1e-9, 2e-3];
        var course = new LoadCourse(seconds, [2, 2, 2, -2, -2, 2, 2, -2, -2], true, 0, Period);

        Assert.Equal((LimitOutcome.Unknown, 2), (Continuous.Judge(course, 25).Outcome, Continuous.Judge(course, 25).Actual));
    }

    [Fact]
    public void A_peak_is_judged_for_the_pulses_that_it_is_given_for()
    {
        Assert.Equal(LimitOutcome.Within, Peak().Judge(Pulses(2.9, 0.15e-3), 25, Continuous).Outcome);

        var verdict = Peak().Judge(Pulses(3.5, 0.15e-3), 25, Continuous);
        Assert.Equal((LimitOutcome.Exceeded, 3.5), (verdict.Outcome, verdict.Actual));
        Assert.Equal(3, verdict.Stretches.Count);
    }

    [Theory]
    [InlineData(0.1e-3, 20.0)] // too long
    [InlineData(1e-3, 10.0)] // too often
    [InlineData(null, 20.0)]
    [InlineData(1e-3, null)]
    public void A_peak_is_unknown_for_other_pulses_and_when_it_does_not_say_for_which(double? seconds, double? dutyCycle)
    {
        foreach (var amps in new[] { 2.0, 3.5 })
        {
            var verdict = Peak(seconds, dutyCycle).Judge(Pulses(amps, 0.15e-3), 25, Continuous);
            Assert.Equal(LimitOutcome.Unknown, verdict.Outcome);
            Assert.NotNull(verdict.Doubt);
        }
    }

    [Fact]
    public void A_peak_is_unknown_when_the_pulses_of_the_circuit_are()
    {
        // Once, so there is no duty cycle.
        Assert.Equal(LimitOutcome.Unknown, Peak().Judge(Pulses(2, 0.15e-3, periods: 1, cycle: null), 25, Continuous).Outcome);

        // All the time.
        Assert.Equal(LimitOutcome.Unknown, Peak(seconds: 1, dutyCycle: 100).Judge(Pulses(2, 0.15e-3, low: 1.5), 25, Continuous).Outcome);

        // Nothing says from where on it is a pulse.
        Assert.Equal(LimitOutcome.Unknown, Peak().Judge(Pulses(2, 0.15e-3), 25).Outcome);
    }

    [Fact]
    public void Without_pulses_a_peak_is_no_question() =>
        Assert.Equal(LimitOutcome.Within, Peak(null, null).Judge(Pulses(0.9, 0.5e-3, cycle: null), 25, Continuous).Outcome);

    [Fact]
    public void A_pulse_that_is_cut_off_at_the_end_was_whole_before()
    {
        // As Pulses, but the measurement begins and ends halfway a pulse.
        double[] seconds = [0, 0.95e-3, 0.95e-3 + 1e-9, 1.05e-3, 1.05e-3 + 1e-9, 1.95e-3, 1.95e-3 + 1e-9, 2.05e-3, 2.05e-3 + 1e-9, 2.95e-3, 2.95e-3 + 1e-9, 3e-3];
        var course = new LoadCourse(seconds, [0, 0, 2, 2, 0, 0, 2, 2, 0, 0, 2, 2], true, 0, Period);

        Assert.Equal(LimitOutcome.Within, Peak(seconds: 0.11e-3, dutyCycle: 11).Judge(course, 25, Continuous).Outcome);
        Assert.Equal(LimitOutcome.Unknown, Peak(seconds: 0.09e-3, dutyCycle: 11).Judge(course, 25, Continuous).Outcome);
    }
}
