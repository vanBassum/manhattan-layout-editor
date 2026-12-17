using System.Collections.Immutable;
using System.Globalization;
using System.Text.RegularExpressions;
using Manhattan.Domain.Designs;

namespace Manhattan.Domain.Simulation;

/// <summary>The values that a parameter gets. They are decimal, so that 0.1 and 0.2 more is 0.3.</summary>
/// <param name="To">The last value, or the first that is not reached when the steps do not end there.</param>
public sealed record SweepAxis(SweepParameter Parameter, decimal From, decimal To, decimal Step)
{
    public IEnumerable<decimal> Values => Enumerable.Range(0, Count).Select(k => From + (k * Step));

    /// <summary>Refused when there are more than a sweep can have.</summary>
    public int Count
    {
        get
        {
            if (Step <= 0)
            {
                throw new DomainException($"The step of {Parameter.Name} has to be above 0.");
            }

            if (To < From)
            {
                throw new DomainException($"{Parameter.Name} has to go up: from a lower value to a higher one.");
            }

            // A double cannot overflow here, and only tells whether the exact division can be done.
            return ((double)To - (double)From) / (double)Step < Sweep.MaxPoints
                ? (int)decimal.Floor((To - From) / Step) + 1
                : throw Sweep.TooMany(MaxText);
        }
    }

    public override string ToString() =>
        string.Create(CultureInfo.InvariantCulture, $"{Parameter.Name} from {From} to {To} {Parameter.Unit} by {Step}");

    private string MaxText => $"{Parameter.Name} alone has more";
}

/// <summary>Something to look at in the result.</summary>
/// <param name="Reading">The name of a reading, such as "Ic(Q2)".</param>
/// <param name="IsAbsolute">Without its sign, so that an NPN and a PNP can be compared.</param>
public sealed record SweepChannel(string Reading, bool IsAbsolute = false);

/// <summary>
/// A measurement that is done again and again while a parameter changes, and all of that for every value of a second one.
/// It does not say what is measured each time.
/// </summary>
public sealed partial record Sweep(SweepAxis X, SweepAxis? Traces, ImmutableArray<SweepChannel> Channels)
{
    public const int MaxPoints = 5000;
    private const int MaxTraces = 50;
    private const int MaxChannels = 8;

    public int Count => X.Count * (Traces?.Count ?? 1);

    /// <summary>The design at every point: first all of the first trace, then all of the next.</summary>
    public IEnumerable<Design> Over(Design design) =>
        from start in Traces is null ? [design] : Traces.Values.Select(value => Traces.Parameter.Set(design, value))
        from value in X.Values
        select X.Parameter.Set(start, value);

    /// <summary>Refuses a sweep that cannot be done with this design.</summary>
    internal void Check(Design design)
    {
        if (X.Count < 2)
        {
            throw new DomainException($"{X.Parameter.Name} needs at least two values.");
        }

        if (Traces is { Count: > MaxTraces })
        {
            throw new DomainException($"{Traces.Parameter.Name} has {Traces.Count} values. A sweep has at most {MaxTraces} traces.");
        }

        if (Traces is not null && Traces.Parameter.Overlaps(X.Parameter))
        {
            throw new DomainException($"{Traces.Parameter.Name} and {X.Parameter.Name} change the same thing. Choose another parameter for one of them.");
        }

        if (Count > MaxPoints)
        {
            throw TooMany($"This one has {Count}");
        }

        if (Channels.Length > MaxChannels)
        {
            throw new DomainException($"A sweep has at most {MaxChannels} channels.");
        }

        if (Channels.Any(channel => string.IsNullOrWhiteSpace(channel.Reading)))
        {
            throw new DomainException("A channel needs a reading, such as \"Ic(Q2)\".");
        }

        // What is between two values that are allowed, is allowed too.
        foreach (var axis in new[] { X, Traces }.OfType<SweepAxis>())
        {
            axis.Parameter.Set(design, axis.From);
            axis.Parameter.Set(design, axis.From + ((axis.Count - 1) * axis.Step));
        }
    }

    internal Sweep RenamePart(string reference, string newReference) => new(
        X with { Parameter = X.Parameter.RenamePart(reference, newReference) },
        Traces is null ? null : Traces with { Parameter = Traces.Parameter.RenamePart(reference, newReference) },
        [
            .. Channels.Select(channel => channel with
            {
                Reading = PartPattern().Replace(channel.Reading, part => part.Value == reference ? newReference : part.Value),
            }),
        ]);

    internal static DomainException TooMany(string found) =>
        new($"A sweep has at most {MaxPoints} points. {found}. Make the steps larger or the range smaller.");

    /// <summary>The part in the name of a reading: Q2 in "Ic(Q2)", RV1 in "I(RV1.1-2)" and R1 in "R1.2", the name of a net.</summary>
    [GeneratedRegex(@"(?<=\()[^().]+(?=[.)])|^[^().]+(?=\.)")]
    private static partial Regex PartPattern();
}
