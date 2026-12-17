using Manhattan.Domain.Limits;

namespace Manhattan.Domain.Tests.Limits;

public sealed class LimitTests
{
    private static Limit Power(double watts, ThermalReference of = ThermalReference.Ambient, double? zeroAt = 150) =>
        new(LimitKind.Power, watts, new(25, of, zeroAt));

    [Theory]
    [InlineData(0.2499, LimitOutcome.Within)]
    [InlineData(0.25, LimitOutcome.Within)]
    [InlineData(0.2501, LimitOutcome.Exceeded)]
    public void Only_more_than_the_limit_is_too_much(double watts, LimitOutcome outcome) =>
        Assert.Equal(outcome, Power(0.25).Judge(watts, 25).Outcome);

    [Theory]
    [InlineData(-20, 1.25)]
    [InlineData(25, 1.25)]
    [InlineData(75, 0.75)]
    [InlineData(150, 0)]
    [InlineData(175, 0)]
    public void A_warm_part_can_lose_less_power(double celsius, double allowed) =>
        Assert.Equal(allowed, Power(1.25).Judge(0, celsius).Allowed, 1e-12);

    [Fact]
    public void Without_how_it_goes_down_only_too_much_is_certain_when_it_is_warmer()
    {
        var limit = Power(1.25, zeroAt: null);

        Assert.Equal(LimitOutcome.Within, limit.Judge(1, 25).Outcome);
        Assert.Equal(LimitOutcome.Unknown, limit.Judge(1, 75).Outcome);
        Assert.Equal(LimitOutcome.Exceeded, limit.Judge(1.3, 75).Outcome);
    }

    [Fact]
    public void For_the_temperature_of_the_case_only_too_much_is_certain()
    {
        var limit = Power(12.5, ThermalReference.Case);

        Assert.Equal(LimitOutcome.Unknown, limit.Judge(1, 25).Outcome);
        Assert.Equal(LimitOutcome.Exceeded, limit.Judge(13, 25).Outcome);

        // Air of 75 °C makes the case at least that warm.
        Assert.Equal(LimitOutcome.Exceeded, limit.Judge(8, 75).Outcome);
    }

    [Fact]
    public void What_the_simulator_leaves_over_is_not_too_much()
    {
        var limit = new Limit(LimitKind.ReverseVoltage, 0);

        Assert.Equal(LimitOutcome.Within, limit.Judge(1e-9, 25).Outcome);
        Assert.Equal(LimitOutcome.Exceeded, limit.Judge(0.1, 25).Outcome);
    }

    [Fact]
    public void Limits_that_say_too_little_or_make_no_sense_are_refused()
    {
        Assert.Throws<DomainException>(() => new Limit(LimitKind.CollectorCurrent, -0.1));
        Assert.Throws<DomainException>(() => new Limit(LimitKind.Voltage, 0));
        Assert.Throws<DomainException>(() => new Limit(LimitKind.Voltage, double.NaN));
        Assert.Throws<DomainException>(() => new Limit(LimitKind.Power, 1));
        Assert.Throws<DomainException>(() => new Limit(LimitKind.Voltage, 1, new(25, ThermalReference.Ambient, 150)));
        Assert.Throws<DomainException>(() => Power(1, zeroAt: 20));
    }

    [Fact]
    public void Only_a_peak_is_given_for_a_pulse()
    {
        Assert.Equal(new(0.005, null), new Limit(LimitKind.PeakCollectorCurrent, 3, pulse: new(0.005, null)).Pulse);
        Assert.Null(new Limit(LimitKind.PeakCollectorCurrent, 3).Pulse);

        Assert.Throws<DomainException>(() => new Limit(LimitKind.CollectorCurrent, 3, pulse: new(0.005, 10)));
        Assert.Throws<DomainException>(() => new Limit(LimitKind.PeakCollectorCurrent, 3, pulse: new(0, 10)));
        Assert.Throws<DomainException>(() => new Limit(LimitKind.PeakCollectorCurrent, 3, pulse: new(0.005, 101)));
    }
}
