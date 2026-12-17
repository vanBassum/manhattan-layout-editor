using System.Globalization;

namespace Manhattan.Domain.Simulation;

/// <summary>
/// How a voltage or a current changes from t = 0, in V or A. It is what the simulator is asked for and what its answer is
/// held against, so there is one formula for both.
/// </summary>
public abstract record Waveform
{
    /// <summary>In s. Nothing changes before it.</summary>
    public abstract double Delay { get; init; }

    /// <summary>Where it starts, and stays until its delay is over.</summary>
    public abstract double First { get; }

    /// <summary>How long it takes before it starts again, in s. Null when it never does.</summary>
    public abstract double? Cycle { get; }

    /// <summary>The time that its fastest change takes, in s. Null when it has no edge that is faster than the rest.</summary>
    public abstract double? ShortestEdge { get; }

    /// <summary>How long a source takes to go to the first level when it starts from rest, in s.</summary>
    public abstract double StartEdge { get; }

    /// <summary>How far it goes between its lowest and its highest.</summary>
    public abstract double Reach { get; }

    public abstract double At(double seconds);

    /// <summary>What a sweep can change of it, as it is now. Null when it has no such thing.</summary>
    public abstract double? ValueOf(SweepKind kind);

    /// <summary>The same with another value for what a sweep changes. Null when it has no such thing.</summary>
    internal virtual Waveform? With(SweepKind kind, double value) => kind == SweepKind.SignalDelay ? this with { Delay = value } : null;

    /// <summary>Refuses what cannot exist, and what the simulator would silently make something else of.</summary>
    /// <param name="subject">Where it is, for the message.</param>
    internal virtual void Check(string subject)
    {
        if (!(Delay >= 0 && double.IsFinite(Delay)))
        {
            throw new DomainException($"The delay of the signal on {subject} cannot be below 0.");
        }
    }

    private protected static void RequireAboveZero(double value, string what, string subject, string why = "")
    {
        if (!(value > 0 && double.IsFinite(value)))
        {
            throw new DomainException($"The {what} of the signal on {subject} has to be above 0.{why}");
        }
    }

    private protected static void RequireLevels(string subject, params double[] levels)
    {
        if (!Array.TrueForAll(levels, double.IsFinite))
        {
            throw new DomainException($"The signal on {subject} needs levels.");
        }
    }

    private protected static string Text(double value) => value.ToString("G6", CultureInfo.InvariantCulture);
}

/// <param name="Phase">In degrees: how far it is in its period when the delay is over.</param>
public sealed record SineWave(double Offset, double Amplitude, double Hertz, double Phase = 0, double Delay = 0) : Waveform
{
    private const double MaxPhase = 360;

    private double Radians => Phase * Math.PI / 180;

    public override double First => Offset + (Amplitude * Math.Sin(Radians));

    public override double? Cycle => 1 / Hertz;

    public override double? ShortestEdge => null;

    public override double StartEdge => TransientSetup.StartEdgeOf(1 / Hertz);

    public override double Reach => 2 * Amplitude;

    public override double At(double seconds) =>
        Offset + (Amplitude * Math.Sin((2 * Math.PI * Hertz * Math.Max(0, seconds - Delay)) + Radians));

    public override double? ValueOf(SweepKind kind) => kind switch
    {
        SweepKind.SignalVoltage or SweepKind.SignalCurrent => Amplitude,
        SweepKind.SignalFrequency => Hertz,
        SweepKind.SignalDelay => Delay,
        _ => null,
    };

    internal override Waveform? With(SweepKind kind, double value) => kind switch
    {
        SweepKind.SignalVoltage or SweepKind.SignalCurrent => this with { Amplitude = value },
        SweepKind.SignalFrequency => this with { Hertz = value },
        _ => base.With(kind, value),
    };

    internal override void Check(string subject)
    {
        base.Check(subject);
        RequireLevels(subject, Offset);
        RequireAboveZero(Amplitude, "amplitude", subject);
        RequireAboveZero(Hertz, "frequency", subject);
        if (!(Math.Abs(Phase) <= MaxPhase))
        {
            throw new DomainException($"The phase of the signal on {subject} is from -360 to 360°.");
        }
    }
}

/// <summary>A signal that goes between two levels in straight lines. All of them are the same shape to a simulator.</summary>
public abstract record EdgedWave : Waveform
{
    private protected const string NoEdge =
        " Nothing changes in no time, and the simulator would make an edge of its own. Use one that is short next to the rest, such as 10 ns.";

    public abstract Trapezoid Shape { get; }

    public override double First => Shape.From;

    public override double? Cycle => double.IsFinite(Shape.Period) ? Shape.Period : null;

    public override double Reach => Math.Abs(Shape.To - Shape.From);

    public override double At(double seconds) => Shape.At(seconds);
}

/// <summary>From one level to the other and back, again and again. All times in s.</summary>
/// <param name="Width">How long it stays at the other level. Infinite when it never goes back.</param>
public readonly record struct Trapezoid(double From, double To, double Delay, double Rise, double Width, double Fall, double Period)
{
    public double At(double seconds)
    {
        var t = seconds - Delay;
        if (t > Period)
        {
            t -= Period * Math.Floor(t / Period);
        }

        return t <= 0 ? From
            : t < Rise ? From + ((To - From) * t / Rise)
            : t <= Rise + Width ? To
            : t < Rise + Width + Fall ? To + ((From - To) * (t - Rise - Width) / Fall)
            : From;
    }
}

/// <param name="Width">How long it is at the high level, without its edges.</param>
public sealed record PulseWave(double Low, double High, double Rise, double Fall, double Width, double Period, double Delay = 0) : EdgedWave
{
    public override Trapezoid Shape => new(Low, High, Delay, Rise, Width, Fall, Period);

    public override double? ShortestEdge => Math.Min(Rise, Fall);

    public override double StartEdge => Rise;

    public override double? ValueOf(SweepKind kind) => kind switch
    {
        SweepKind.SignalVoltage or SweepKind.SignalCurrent => (High - Low) / 2,
        SweepKind.SignalFrequency => 1 / Period,
        SweepKind.SignalEdge => Rise,
        SweepKind.SignalWidth => Width,
        SweepKind.SignalDelay => Delay,
        _ => null,
    };

    internal override Waveform? With(SweepKind kind, double value) => kind switch
    {
        SweepKind.SignalVoltage or SweepKind.SignalCurrent => this with { Low = ((Low + High) / 2) - value, High = ((Low + High) / 2) + value },
        SweepKind.SignalFrequency => this with { Period = 1 / value },
        SweepKind.SignalEdge => this with { Rise = value, Fall = value },
        SweepKind.SignalWidth => this with { Width = value },
        _ => base.With(kind, value),
    };

    internal override void Check(string subject)
    {
        base.Check(subject);
        RequireLevels(subject, Low, High);
        RequireAboveZero(Rise, "rise time", subject, NoEdge);
        RequireAboveZero(Fall, "fall time", subject, NoEdge);
        RequireAboveZero(Width, "width", subject);
        RequireAboveZero(Period, "period", subject);

        // Times that fit exactly can add up to just above the period.
        if (Rise + Width + Fall > Period * (1 + 1e-9))
        {
            throw new DomainException(
                $"The pulse on {subject} does not fit in its period: with its edges it takes {Text(Rise + Width + Fall)} s, and the period is {Text(Period)} s.");
        }
    }
}

/// <param name="Rise">How long it takes to go from low to high.</param>
/// <param name="Fall">How long it takes to go back.</param>
/// <param name="DutyCycle">The part of a period that it is above the middle, in percent.</param>
public sealed record SquareWave(double Low, double High, double Hertz, double Rise, double Fall, double DutyCycle = 50, double Delay = 0) : EdgedWave
{
    /// <summary>The time that it has for its edges: half of each of them is above the middle, and half of each below it.</summary>
    private double Room => 2 * Math.Min(DutyCycle, 100 - DutyCycle) / 100 / Hertz;

    public override Trapezoid Shape => new(Low, High, Delay, Rise, (DutyCycle / 100 / Hertz) - ((Rise + Fall) / 2), Fall, 1 / Hertz);

    public override double? ShortestEdge => Math.Min(Rise, Fall);

    public override double StartEdge => Rise;

    public override double? ValueOf(SweepKind kind) => kind switch
    {
        SweepKind.SignalVoltage or SweepKind.SignalCurrent => (High - Low) / 2,
        SweepKind.SignalFrequency => Hertz,
        SweepKind.SignalEdge => Rise,
        SweepKind.SignalDelay => Delay,
        _ => null,
    };

    internal override Waveform? With(SweepKind kind, double value) => kind switch
    {
        SweepKind.SignalVoltage or SweepKind.SignalCurrent => this with { Low = ((Low + High) / 2) - value, High = ((Low + High) / 2) + value },
        SweepKind.SignalFrequency => this with { Hertz = value },
        SweepKind.SignalEdge => this with { Rise = value, Fall = value },
        _ => base.With(kind, value),
    };

    internal override void Check(string subject)
    {
        base.Check(subject);
        RequireLevels(subject, Low, High);
        RequireAboveZero(Hertz, "frequency", subject);
        RequireAboveZero(Rise, "rise time", subject, NoEdge);
        RequireAboveZero(Fall, "fall time", subject, NoEdge);
        if (!(DutyCycle is > 0 and < 100))
        {
            throw new DomainException($"The duty cycle of the signal on {subject} is between 0 and 100%.");
        }

        if (Rise + Fall >= Room)
        {
            throw new DomainException($"The edges of the signal on {subject} do not fit. Together they have to be shorter than {Text(Room)} s.");
        }
    }
}

/// <summary>Up from the low level and down again, without staying anywhere.</summary>
/// <param name="Symmetry">The part of a period that it goes up, in percent.</param>
public sealed record TriangleWave(double Low, double High, double Hertz, double Symmetry = 50, double Delay = 0) : EdgedWave
{
    /// <summary>The simulator makes a pulse that lasts forever of one that stays nowhere, so it stays for this part of a period.</summary>
    private const double Top = 1e-9;

    private const double LeastSymmetry = 0.1;

    /// <summary>Below this it is a sawtooth, and then one side of it is an edge.</summary>
    private const double Sawtooth = 5;

    private double LeastSide => Math.Min(Symmetry, 100 - Symmetry);

    public override Trapezoid Shape => new(
        Low, High, Delay, Symmetry / 100 / Hertz, Top / Hertz, ((100 - Symmetry) / 100 / Hertz) - (Top / Hertz), 1 / Hertz);

    public override double? ShortestEdge => LeastSide < Sawtooth ? LeastSide / 100 / Hertz : null;

    public override double StartEdge => TransientSetup.StartEdgeOf(1 / Hertz);

    public override double? ValueOf(SweepKind kind) => kind switch
    {
        SweepKind.SignalVoltage or SweepKind.SignalCurrent => (High - Low) / 2,
        SweepKind.SignalFrequency => Hertz,
        SweepKind.SignalDelay => Delay,
        _ => null,
    };

    internal override Waveform? With(SweepKind kind, double value) => kind switch
    {
        SweepKind.SignalVoltage or SweepKind.SignalCurrent => this with { Low = ((Low + High) / 2) - value, High = ((Low + High) / 2) + value },
        SweepKind.SignalFrequency => this with { Hertz = value },
        _ => base.With(kind, value),
    };

    internal override void Check(string subject)
    {
        base.Check(subject);
        RequireLevels(subject, Low, High);
        RequireAboveZero(Hertz, "frequency", subject);
        if (!(LeastSide >= LeastSymmetry))
        {
            throw new DomainException(
                $"The symmetry of the signal on {subject} is from {Text(LeastSymmetry)} to {Text(100 - LeastSymmetry)}%: nothing goes up or down in no time.");
        }
    }
}

/// <summary>From one level to another, once.</summary>
public sealed record StepWave(double From, double To, double Rise, double Delay = 0) : EdgedWave
{
    public override Trapezoid Shape => new(From, To, Delay, Rise, double.PositiveInfinity, Rise, double.PositiveInfinity);

    public override double? ShortestEdge => Rise;

    public override double StartEdge => Rise;

    public override double? ValueOf(SweepKind kind) => kind switch
    {
        SweepKind.SignalVoltage or SweepKind.SignalCurrent => To - From,
        SweepKind.SignalEdge => Rise,
        SweepKind.SignalDelay => Delay,
        _ => null,
    };

    internal override Waveform? With(SweepKind kind, double value) => kind switch
    {
        SweepKind.SignalVoltage or SweepKind.SignalCurrent => this with { To = From + value },
        SweepKind.SignalEdge => this with { Rise = value },
        _ => base.With(kind, value),
    };

    internal override void Check(string subject)
    {
        base.Check(subject);
        RequireLevels(subject, From, To);
        RequireAboveZero(Rise, "rise time", subject, NoEdge);
    }
}
