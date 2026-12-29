using System.Globalization;
using System.Numerics;
using Manhattan.Domain.Designs;
using Manhattan.Domain.Library;

namespace Manhattan.Domain.Simulation;

/// <summary>How a circuit is asked for its answer to small signals: which frequencies, and where the signal comes in.</summary>
/// <param name="Excitation">Null until somebody chooses. It is never guessed.</param>
/// <param name="Traces">A parameter: everything is measured for each of its values.</param>
/// <param name="HasTraces">Whether that is done. When it is off it only remembers how it was set.</param>
public sealed record AcSetup(FrequencyRange Frequencies, Excitation? Excitation, SweepAxis? Traces = null, bool HasTraces = true)
{
    /// <summary>Of all traces together.</summary>
    public const int MaxPoints = 50_000;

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

    /// <summary>Refuses what cannot be done with this design. That nobody chose an excitation is no reason yet.</summary>
    public void Check(Design design)
    {
        Excitation?.Check(design);
        var points = Frequencies.Count;
        if (ActiveTraces is not { } traces)
        {
            return;
        }

        if (traces.Parameter.IsOfSignal)
        {
            throw new DomainException($"{traces.Parameter.Name} does nothing for small signals. Change it in the transient analysis.");
        }

        traces.Check(design);
        if (points * traces.Count > MaxPoints)
        {
            throw new DomainException(
                $"All traces together have at most {MaxPoints} points. This is {traces.Count} traces of {points}. Use fewer traces or frequencies.");
        }
    }

    internal AcSetup Rename(string subject, string newSubject) => this with
    {
        Excitation = Excitation?.Rename(subject, newSubject),
        Traces = Traces is null ? null : Traces with { Parameter = Traces.Parameter.Rename(subject, newSubject) },
    };
}

/// <summary>The frequencies of a measurement, in Hz.</summary>
/// <param name="To">The last one, or the first that is not reached when the steps of a decade do not end there.</param>
/// <param name="Points">In every decade, or in all when they are not logarithmic.</param>
public sealed record FrequencyRange(double From, double To, int Points, bool IsLogarithmic = true)
{
    public const int MaxCount = 2000;
    private const double Lowest = 1e-3;
    private const double Highest = 1e12;

    /// <summary>Refused when it is no range, or has too many frequencies.</summary>
    public int Count
    {
        get
        {
            if (!(From >= Lowest && To <= Highest && From < To))
            {
                throw new DomainException(
                    "The frequencies go up, from 0.001 Hz at the lowest to 1 THz at the highest. At 0 Hz there is only the operating point.");
            }

            // A little more, as a whole number of decades can come out just below.
            var count = IsLogarithmic ? Math.Floor((Points * Math.Log10(To / From)) + 1e-9) + 1 : Points;
            return Points < 1 || count < 2 ? throw new DomainException("There have to be at least two frequencies.")
                : count > MaxCount ? throw new DomainException(
                    string.Create(CultureInfo.InvariantCulture, $"There are at most {MaxCount} frequencies. This is {count}. Use fewer points or a smaller range."))
                : (int)count;
        }
    }

    public IReadOnlyList<double> Values
    {
        get
        {
            var count = Count;
            return
            [
                .. Enumerable.Range(0, count).Select(k =>
                    IsLogarithmic ? From * Math.Pow(10, (double)k / Points) : From + ((To - From) * k / (count - 1))),
            ];
        }
    }
}

public enum ExcitationKind
{
    /// <summary>A supply that keeps a voltage.</summary>
    Voltage,

    /// <summary>A supply that drives a current, or a current source in the schematic.</summary>
    Current,
}

/// <summary>The small signal, on top of the direct voltage or current of a source. All other sources have none.</summary>
/// <param name="Subject">The supply or the part.</param>
/// <param name="Amplitude">In V or A.</param>
/// <param name="Phase">In degrees.</param>
public sealed record Excitation(ExcitationKind Kind, string Subject, double Amplitude = 1, double Phase = 0)
{
    private const double MaxPhase = 360;

    /// <summary>As a number: the amplitude with its phase.</summary>
    public Complex ToComplex() => Complex.FromPolarCoordinates(Amplitude, Phase * Math.PI / 180);

    /// <summary>The small signal of a supply: none, unless it is where the signal comes in.</summary>
    public Complex SignalOf(Supply supply) => supply.Name == Subject ? ToComplex() : Complex.Zero;

    internal void Check(Design design)
    {
        if (!(Amplitude > 0 && double.IsFinite(Amplitude)))
        {
            throw new DomainException("The amplitude of the excitation has to be above 0.");
        }

        if (!(Math.Abs(Phase) <= MaxPhase))
        {
            throw new DomainException("The phase of the excitation is from -360 to 360°.");
        }

        var choices = ChoicesIn(design);
        if (!choices.Contains((Kind, Subject)))
        {
            var known = choices.Select(choice => choice.Subject).ToList();
            throw new DomainException(
                $"There is no {(Kind == ExcitationKind.Voltage ? "voltage" : "current")} supply \"{Subject}\" for the signal to come in. "
                + (known.Count > 0 ? $"There are {string.Join(", ", known)}." : "Connect a supply to the input first, such as 0 V."));
        }
    }

    /// <summary>Everything that can be one in a design.</summary>
    public static IReadOnlyList<(ExcitationKind Kind, string Subject)> ChoicesIn(Design design) =>
    [
        .. design.Bench.Supplies.Values.Select(supply =>
            (supply.Kind == SupplyKind.Voltage ? ExcitationKind.Voltage : ExcitationKind.Current, supply.Name)),
        .. design.Parts.Values.Where(part => part.Definition.Behavior == Behavior.CurrentSource).Select(part => (ExcitationKind.Current, part.Reference)),
    ];

    internal Excitation Rename(string subject, string newSubject) => Subject == subject ? this with { Subject = newSubject } : this;
}

public enum AcQuantity
{
    /// <summary>The magnitude of a ratio in dB.</summary>
    Gain,
    Magnitude,

    /// <summary>Above -180° and up to 180°.</summary>
    Phase,

    /// <summary>Without jumps.</summary>
    UnwrappedPhase,
    GroupDelay,
}

/// <summary>Something to look at in the answer to small signals.</summary>
/// <param name="Reading">The name of a reading, such as "VOUT" or "Ic(Q2)".</param>
/// <param name="Reference">The reading it is divided by. Null to look at it by itself.</param>
public sealed record AcChannel(string Reading, string? Reference, AcQuantity Quantity)
{
    internal AcChannel Rename(string subject, string newSubject) => this with
    {
        Reading = Channel.RenameIn(Reading, subject, newSubject),
        Reference = Reference is null ? null : Channel.RenameIn(Reference, subject, newSubject),
    };
}
