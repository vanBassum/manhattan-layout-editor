using System.Globalization;

namespace Manhattan.Domain.Limits;

/// <summary>What a temperature in a datasheet is measured at.</summary>
public enum ThermalReference
{
    /// <summary>The air around the part.</summary>
    Ambient,

    /// <summary>The outside of the part, such as on a heatsink.</summary>
    Case,
}

/// <summary>For which temperature a power is given.</summary>
/// <param name="Celsius">The power is allowed up to here.</param>
/// <param name="ZeroAt">Where nothing is allowed any more. In between it goes down in a straight line. Null when nobody said.</param>
public sealed record PowerCondition(double Celsius, ThermalReference Of, double? ZeroAt);

/// <summary>For which pulses a peak is given. What is not known stays unknown: then nothing can be said about a real one.</summary>
/// <param name="Seconds">A pulse takes at most this long.</param>
/// <param name="DutyCycle">The part of the time that there is a pulse is at most this, in percent.</param>
public sealed record PulseCondition(double? Seconds, double? DutyCycle);

/// <summary>The most that a part can take of one thing, as its maker says.</summary>
public sealed partial record Limit
{
    /// <summary>What a simulator leaves over is no reason to warn: a millionth of the limit, and a millionth of a volt, ampere or watt.</summary>
    private const double Slack = 1e-6;

    public LimitKind Kind { get; }

    /// <summary>Never below 0, also for a PNP: the sign in a datasheet only says which way.</summary>
    public double Max { get; }

    /// <summary>Always there for a power, and never for anything else.</summary>
    public PowerCondition? At { get; }

    /// <summary>Only for a peak. Null when the datasheet says nothing about the pulse.</summary>
    public PulseCondition? Pulse { get; }

    /// <summary>What else the datasheet says about it, to read.</summary>
    public string? Condition { get; }

    /// <summary>Where it is in the datasheet.</summary>
    public int? Page { get; }

    public Limit(LimitKind kind, double max, PowerCondition? at = null, string? condition = null, int? page = null, PulseCondition? pulse = null)
    {
        // A capacitor with a plus can be one that allows nothing the other way.
        if (!double.IsFinite(max) || max < 0 || (max == 0 && kind != LimitKind.ReverseVoltage))
        {
            throw new DomainException($"The limit {kind} has to be above 0, also for a PNP. It is {Text(max)}.");
        }

        if (kind == LimitKind.Power != at is not null)
        {
            throw new DomainException(kind == LimitKind.Power
                ? "A power needs the temperature it is given for, and whether that is of the air or of the case: that can differ by a factor of ten."
                : $"Only a power has a temperature. {kind} has none.");
        }

        if (at is not null && (!double.IsFinite(at.Celsius) || at.ZeroAt is { } zero && !(zero > at.Celsius && double.IsFinite(zero))))
        {
            throw new DomainException($"A power goes down to 0 above the temperature it is given for, {Text(at.Celsius)} °C.");
        }

        if (pulse is not null && LimitKinds.ContinuousOf(kind) is null)
        {
            throw new DomainException($"Only a peak has a pulse. {kind} is for as long as it lasts.");
        }

        if (pulse is not null && (pulse.Seconds is { } seconds && !(seconds > 0 && double.IsFinite(seconds)) || pulse.DutyCycle is not (null or > 0 and <= 100)))
        {
            throw new DomainException("A pulse takes longer than 0 s, and its duty cycle is above 0 and at most 100%.");
        }

        if (page < 1)
        {
            throw new DomainException("The pages of a datasheet start at 1.");
        }

        (Kind, Max, At, Pulse) = (kind, max, at, pulse);
        (Condition, Page) = (string.IsNullOrWhiteSpace(condition) ? null : condition.Trim(), page);
    }

    /// <param name="celsius">How warm the air is.</param>
    public LimitVerdict Judge(double actual, double celsius)
    {
        var (allowed, doubt) = AllowedAt(celsius);
        return IsTooMuch(actual, allowed)
            ? new(LimitOutcome.Exceeded, allowed, null)
            : new(doubt is null ? LimitOutcome.Within : LimitOutcome.Unknown, allowed, doubt);
    }

    private static bool IsTooMuch(double actual, double allowed) => actual > (allowed * (1 + Slack)) + Slack;

    /// <returns>No more than this is allowed. With a doubt it can also be less.</returns>
    private (double Allowed, string? Doubt) AllowedAt(double celsius)
    {
        if (At is not { } at)
        {
            return (Max, null);
        }

        var isWarmer = celsius > at.Celsius;
        var allowed = isWarmer && at.ZeroAt is { } zero
            ? Max * Math.Max(0, (zero - celsius) / (zero - at.Celsius))
            : Max;
        if (at.Of == ThermalReference.Case)
        {
            // The case is at least as warm as the air, so above this it is too much, whatever the heatsink.
            return (allowed, "It is given for the temperature of the case, and how warm that is, is not known.");
        }

        return (allowed, isWarmer && at.ZeroAt is null
            ? $"It is given for {Text(at.Celsius)} °C, and not how much less it is at {Text(celsius)} °C."
            : null);
    }

    private static string Text(double value) => value.ToString(CultureInfo.InvariantCulture);
}

/// <param name="Allowed">The most that is allowed at this temperature.</param>
/// <param name="Doubt">Why it cannot be said, when it is unknown.</param>
public sealed record LimitVerdict(LimitOutcome Outcome, double Allowed, string? Doubt);

public enum LimitOutcome
{
    Within,
    Exceeded,

    /// <summary>It cannot be said. That is not the same as within.</summary>
    Unknown,
}
