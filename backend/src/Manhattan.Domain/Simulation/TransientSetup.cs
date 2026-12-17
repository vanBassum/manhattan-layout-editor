using System.Collections.Immutable;
using System.Globalization;
using Manhattan.Domain.Designs;

namespace Manhattan.Domain.Simulation;

/// <summary>Where a measurement over the time begins.</summary>
public enum StartPoint
{
    /// <summary>With every source at its direct value, as before somebody switches the signals on.</summary>
    Rest,

    /// <summary>As if every signal has been at its first level forever.</summary>
    FirstLevel,
}

/// <summary>How the simulator goes from one moment to the next.</summary>
public enum IntegrationMethod
{
    /// <summary>The most accurate, but it can make a small oscillation that the circuit does not have.</summary>
    Trapezoidal,

    /// <summary>Less accurate and without such an oscillation. It also damps one that the circuit does have.</summary>
    Gear,
}

/// <summary>What a source does from t = 0, in absolute values. Before that it has its direct voltage or current.</summary>
/// <param name="Subject">The net or the part.</param>
/// <param name="Waveform">Null when it keeps its direct value.</param>
public sealed record Signal(ExcitationKind Kind, string Subject, Waveform? Waveform)
{
    /// <summary>The value at a moment. From rest it first goes to the first level of the signal, in the time of an edge.</summary>
    /// <param name="rest">The direct value of the source.</param>
    public double ValueAt(double seconds, double rest, StartPoint start) => Waveform switch
    {
        null => rest,
        _ when start == StartPoint.FirstLevel => Waveform.At(seconds),
        _ => Waveform.At(seconds) + ((rest - Waveform.First) * Math.Max(0, 1 - (seconds / Waveform.StartEdge))),
    };

    internal Signal RenamePart(string reference, string newReference) =>
        Kind == ExcitationKind.Current && Subject == reference ? this with { Subject = newReference } : this;
}

/// <summary>The time that a measurement is done with, with nothing left to choose. All in s.</summary>
/// <param name="Start">From where it is shown. It is always calculated from 0.</param>
/// <param name="MaxStep">The simulator takes smaller steps where it has to, and never larger ones.</param>
public sealed record TransientTime(double Start, double Stop, double MaxStep)
{
    /// <summary>How many steps there are at least. With fast changes there are more.</summary>
    public int Steps => (int)Math.Min(int.MaxValue, Math.Ceiling(Stop / MaxStep * (1 - 1e-12)));
}

/// <summary>How a circuit is measured over the time: which signals come in, and how long and how closely it is followed.</summary>
/// <remarks>The design that is asked for in here always has this setup on its bench, as a sweep can change the signals in it.</remarks>
/// <param name="Signals">At most one for a source. Without any the circuit stays at rest.</param>
/// <param name="Start">From where it is shown, in s. It is always calculated from 0.</param>
/// <param name="Stop">In s. Null for three periods of every signal.</param>
/// <param name="MaxStep">In s. Null for one that fits the signals.</param>
/// <param name="IsVerified">Whether all of it is calculated once more with smaller steps, which tells about how large the error is.</param>
/// <param name="Traces">A parameter: everything is measured for each of its values.</param>
/// <param name="HasTraces">Whether that is done. When it is off it only remembers how it was set.</param>
public sealed record TransientSetup(
    ImmutableArray<Signal> Signals,
    double Start = 0,
    double? Stop = null,
    double? MaxStep = null,
    StartPoint From = StartPoint.Rest,
    IntegrationMethod Method = IntegrationMethod.Trapezoidal,
    bool IsVerified = true,
    SweepAxis? Traces = null,
    bool HasTraces = true)
{
    public const int MaxSteps = 200_000;

    /// <summary>Of all traces together.</summary>
    public const int MaxTotalSteps = 2_000_000;

    /// <summary>Why there is no time to measure with.</summary>
    public const string WithoutStop = "Set Stop: without a signal that repeats, nothing says how long to measure.";

    /// <summary>More are not taken without asking. At an edge the simulator takes the smaller steps that it needs by itself.</summary>
    private const int EnoughSteps = 50_000;

    /// <summary>With fewer the top of a sine is missed by more than 1%, and nothing says so.</summary>
    internal const int LeastStepsPerCycle = 20;

    private const int StepsPerCycle = 200;
    private const int StepsPerEdge = 20;
    private const int StepsInSight = 1000;
    private const int CyclesInSight = 3;

    /// <summary>What to measure for each trace. Null when there is only one, of the design as it is.</summary>
    public SweepAxis? ActiveTraces => HasTraces ? Traces : null;

    /// <summary>The design of every trace.</summary>
    public IEnumerable<Design> Over(Design design) =>
        ActiveTraces is { } traces ? traces.Values.Select(value => traces.Parameter.Set(design, value)) : [design];

    /// <summary>The design of one trace. Refused when there is no such trace.</summary>
    /// <param name="trace">Null when there is only one.</param>
    public Design At(Design design, decimal? trace) => (ActiveTraces, trace) switch
    {
        (null, null) => design,
        ({ } traces, { } value) when traces.Values.Contains(value) => traces.Parameter.Set(design, value),
        _ => throw new DomainException("The measurement has no such trace."),
    };

    /// <summary>
    /// The time to measure with. It is the same for all traces, and as close as one of them needs it, so that they can be
    /// compared. Null as long as nothing says how long to measure. Refused when there is nothing to see.
    /// </summary>
    public TransientTime? TimeOf(Design design)
    {
        var waves = WavesOf(design);
        var ends = waves.Where(wave => wave.Cycle is not null).Select(wave => wave.Delay + (CyclesInSight * wave.Cycle!.Value)).ToList();
        if (Stop is null && ends.Count == 0)
        {
            return null;
        }

        var stop = Stop ?? WithoutRounding(ends.Max());
        if (Start >= stop)
        {
            throw new DomainException($"Start has to be before Stop, which is at {Text(stop)} s.");
        }

        var fitting = waves.SelectMany(wave => new[] { wave.ShortestEdge / StepsPerEdge, wave.Cycle / StepsPerCycle }).OfType<double>()
            .Append((stop - Start) / StepsInSight).Min();
        var most = Math.Min(EnoughSteps, MaxTotalSteps / (ActiveTraces?.Count ?? 1));
        return new(Start, stop, MaxStep ?? Math.Max(Readable(fitting), stop / most));
    }

    /// <summary>Refuses what cannot be done with this design. That there is no stop yet is no reason.</summary>
    public void Check(Design design)
    {
        CheckSignals(design);
        if (!(Start >= 0 && double.IsFinite(Start)))
        {
            throw new DomainException("Start is 0 or later, as the signals begin at 0.");
        }

        if (Stop is { } stop && !(stop > Start && double.IsFinite(stop)))
        {
            throw new DomainException("Stop has to be later than Start.");
        }

        if (MaxStep is { } step && !(step > 0 && double.IsFinite(step)))
        {
            throw new DomainException("Max step has to be above 0.");
        }

        ActiveTraces?.Check(design);
        if (TimeOf(design) is { } time)
        {
            CheckTime(time, design);
        }
    }

    private void CheckSignals(Design design)
    {
        if (Signals.GroupBy(signal => (signal.Kind, signal.Subject)).FirstOrDefault(subject => subject.Count() > 1) is { } twice)
        {
            throw new DomainException($"{twice.Key.Subject} has two signals. A source has at most one.");
        }

        var choices = Excitation.ChoicesIn(design);
        foreach (var signal in Signals)
        {
            if (!choices.Contains((signal.Kind, signal.Subject)))
            {
                throw new DomainException(
                    $"There is no {(signal.Kind == ExcitationKind.Voltage ? "source on a net" : "current source")} \"{signal.Subject}\" for a signal. "
                    + (choices.Count > 0
                        ? $"There are {string.Join(", ", choices.Select(choice => choice.Subject))}."
                        : "Put a source on the input first, such as 0 V."));
            }

            signal.Waveform?.Check(signal.Subject);
        }
    }

    private void CheckTime(TransientTime time, Design design)
    {
        if (time.MaxStep > time.Stop - time.Start)
        {
            throw new DomainException("Max step is longer than the time from Start to Stop.");
        }

        var traces = ActiveTraces?.Count ?? 1;
        if (time.Steps > MaxSteps || (double)time.Steps * traces > MaxTotalSteps)
        {
            throw new DomainException(string.Create(
                CultureInfo.InvariantCulture,
                $"This takes at least {(double)time.Steps * traces:N0} steps{(traces > 1 ? $" for {traces} traces" : "")}. There are at most {MaxSteps:N0} for a trace, and {MaxTotalSteps:N0} for all of them. Use a larger Max step, an earlier Stop{(traces > 1 ? " or fewer traces" : "")}."));
        }

        if (WavesOf(design).Min(wave => wave.Cycle) is { } cycle && time.MaxStep * LeastStepsPerCycle > cycle * (1 + 1e-9))
        {
            throw new DomainException(
                $"There are too few steps to see the signal: it needs at least {LeastStepsPerCycle} in a period. Make Max step at most {Text(cycle / LeastStepsPerCycle)} s.");
        }
    }

    internal static double StartEdgeOf(double cycle) => cycle / StepsPerCycle;

    internal TransientSetup RenamePart(string reference, string newReference) => this with
    {
        Signals = [.. Signals.Select(signal => signal.RenamePart(reference, newReference))],
        Traces = Traces switch
        {
            // The parameter does not say whether it is of a net or of a part. The signal that it changes does.
            { Parameter: { IsOfSignal: true } parameter } =>
                parameter.Subject == reference && Signals.Any(signal => signal.RenamePart(reference, newReference) != signal)
                    ? Traces with { Parameter = parameter with { Subject = newReference } }
                    : Traces,
            { } traces => traces with { Parameter = traces.Parameter.RenamePart(reference, newReference) },
            null => null,
        },
    };

    /// <summary>Of all traces, as long as they differ in that.</summary>
    private List<Waveform> WavesOf(Design design)
    {
        var signals = ActiveTraces is { Parameter.IsOfSignal: true }
            ? Over(design).SelectMany(trace => trace.Bench.Transient?.Signals ?? [])
            : Signals;
        return [.. signals.Select(signal => signal.Waveform).OfType<Waveform>()];
    }

    /// <summary>Three digits, and never more than it was.</summary>
    private static double Readable(double seconds)
    {
        var digit = Math.Floor(Math.Log10(seconds)) - 2;
        var number = Math.Floor((seconds * Math.Pow(10, -digit)) + 1e-6);
        return double.Parse(string.Create(CultureInfo.InvariantCulture, $"{number}e{digit}"), CultureInfo.InvariantCulture);
    }

    private static double WithoutRounding(double seconds) =>
        double.Parse(seconds.ToString("G12", CultureInfo.InvariantCulture), CultureInfo.InvariantCulture);

    private static string Text(double value) => value.ToString("G6", CultureInfo.InvariantCulture);
}
