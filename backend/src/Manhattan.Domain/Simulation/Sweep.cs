using System.Globalization;
using Manhattan.Domain.Designs;

namespace Manhattan.Domain.Simulation;

/// <summary>
/// The values that a parameter gets: from From by Step, a number of points from From to To with both of them, or the
/// values that are listed. They are decimal, so that 0.1 and 0.2 more is 0.3.
/// </summary>
/// <param name="To">The last value, or the first that is not reached when the steps do not end there.</param>
/// <param name="Points">How many values there are, From and To included. Null when Step sets them; Step is then kept to go back to.</param>
/// <param name="IsLogarithmic">With Points: each value is the same factor larger than the one before, instead of the same amount.</param>
/// <param name="Listed">The values themselves. They go from high to low when they are listed that way, and else from low to high. From, To, Step and Points are then kept to go back to.</param>
public sealed record SweepAxis(
    SweepParameter Parameter,
    decimal From,
    decimal To,
    decimal Step,
    int? Points = null,
    bool IsLogarithmic = false,
    IReadOnlyList<decimal>? Listed = null)
{
    /// <summary>So many that a point between two others still comes back the same from a double.</summary>
    private const int Digits = 12;

    public IEnumerable<decimal> Values => Listed is { } listed
        ? Ordered(listed)
        : Points is int points
        ? Enumerable.Range(0, Count).Select(k => k == points - 1 ? To : Rounded(Between(k, points)))
        : Enumerable.Range(0, Count).Select(k => From + (k * Step));

    /// <summary>Refused when there are more than a sweep can have.</summary>
    public int Count
    {
        get
        {
            if (Listed is { } listed)
            {
                return listed.Count == 0 ? throw new DomainException($"{Parameter.Name} needs at least one value.")
                    : listed.Count <= Sweep.MaxPoints ? Ordered(listed).Count
                    : throw Sweep.TooMany(MaxText);
            }

            if (IsLogarithmic && Points is null)
            {
                throw new DomainException($"{Parameter.Name} is logarithmic: it goes by a number of points, not by a step.");
            }

            if (IsLogarithmic && From <= 0)
            {
                throw new DomainException($"{Parameter.Name} is logarithmic, so it starts above 0, not at {Text(From)}.");
            }

            if (Points is int points)
            {
                return points < 2 ? throw new DomainException($"{Parameter.Name} needs at least 2 points.")
                    : To < From ? throw new DomainException($"{Parameter.Name} has to go up: from a lower value to a higher one.")
                    : points <= Sweep.MaxPoints ? points
                    : throw Sweep.TooMany(MaxText);
            }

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

    /// <summary>Refuses values that this design cannot have, and more of them than there can be traces.</summary>
    internal void Check(Design design)
    {
        if (Count > Sweep.MaxTraces)
        {
            throw new DomainException($"{Parameter.Name} has {Count} values. There are at most {Sweep.MaxTraces} traces.");
        }

        CheckEnds(design);
    }

    /// <summary>What is between two values that are allowed, is allowed too.</summary>
    internal void CheckEnds(Design design)
    {
        Parameter.Set(design, Values.First());
        Parameter.Set(design, Values.Last());
    }

    public override string ToString() => Listed is not null
        ? $"{Parameter.Name} at {string.Join(", ", Values.Select(Text))} {Parameter.Unit}"
        : Points is int points
        ? $"{Parameter.Name} from {Text(From)} to {Text(To)} {Parameter.Unit} in {points} points{(IsLogarithmic ? ", logarithmic" : "")}"
        : $"{Parameter.Name} from {Text(From)} to {Text(To)} {Parameter.Unit} by {Text(Step)}";

    public bool Equals(SweepAxis? other) =>
        other is not null
        && (Parameter, From, To, Step, Points, IsLogarithmic) == (other.Parameter, other.From, other.To, other.Step, other.Points, other.IsLogarithmic)
        && (Listed ?? []).SequenceEqual(other.Listed ?? [])
        && (Listed is null) == (other.Listed is null);

    public override int GetHashCode() => HashCode.Combine(Parameter, From, To, Step, Points, IsLogarithmic, Listed?.Count);

    /// <summary>Each value once. Refused when two are the same.</summary>
    private List<decimal> Ordered(IReadOnlyList<decimal> listed)
    {
        var ordered = listed.Order().ToList();
        for (var k = 1; k < ordered.Count; k++)
        {
            if (ordered[k] == ordered[k - 1])
            {
                throw new DomainException($"{Parameter.Name} has {Text(ordered[k])} twice.");
            }
        }

        if (listed.Zip(listed.Skip(1)).All(pair => pair.First > pair.Second))
        {
            ordered.Reverse();
        }

        return ordered;
    }

    private decimal Between(int k, int points) => IsLogarithmic
        ? (decimal)((double)From * Math.Pow((double)To / (double)From, (double)k / (points - 1)))
        : From + ((To - From) * k / (points - 1));

    private static string Text(decimal value) => value.ToString(CultureInfo.InvariantCulture);

    private static decimal Rounded(decimal value)
    {
        if (value == 0)
        {
            return 0;
        }

        var places = Digits - 1 - (int)Math.Floor(Math.Log10((double)Math.Abs(value)));
        return places is >= 0 and <= 28 ? Math.Round(value, places) : value;
    }

    private string MaxText => $"{Parameter.Name} alone has more";
}

/// <summary>
/// A measurement that is done again and again while a parameter changes, and all of that for every value of a second one.
/// It does not say what is measured each time.
/// </summary>
public sealed record Sweep(SweepAxis X, SweepAxis? Traces)
{
    public const int MaxPoints = 5000;
    internal const int MaxTraces = 50;

    public int Count => X.Count * (Traces?.Count ?? 1);

    /// <summary>The sweep of the sweeper on the bench, as the viewer runs it.</summary>
    /// <returns>Null without a sweeper. Refused when it cannot go through its range.</returns>
    public static Sweep? Of(Bench bench)
    {
        var values = new BenchValues(bench);
        if (values.Numbers.Sweepers.Values.FirstOrDefault() is not { } sweeper)
        {
            return null;
        }

        if ((values.Problems.FirstOrDefault(problem => problem.Instrument == sweeper.Name).Message ?? sweeper.Problem) is { } problem)
        {
            throw new DomainException($"{sweeper.Name} cannot run. {problem}");
        }

        List<decimal> listed = [.. sweeper.Values.Select(value => (decimal)value)];
        return new(new(new(SweepKind.Sweeper, sweeper.Name), listed.Min(), listed.Max(), Step: 1, Listed: listed), null);
    }

    /// <summary>The design at every point: first all of the first trace, then all of the next.</summary>
    public IEnumerable<Design> Over(Design design) =>
        from start in Traces is null ? [design] : Traces.Values.Select(value => Traces.Parameter.Set(design, value))
        from value in X.Values
        select X.Parameter.Set(start, value);

    /// <summary>Refuses a sweep that cannot be done with this design.</summary>
    public void Check(Design design)
    {
        if (X.Count < 2)
        {
            throw new DomainException($"{X.Parameter.Name} needs at least two values.");
        }

        Traces?.Check(design);
        if (new[] { X, Traces }.FirstOrDefault(axis => axis?.Parameter.DoesNothingAtRest == true) is { } idle)
        {
            throw new DomainException(
                $"{idle.Parameter.Name} does nothing in a circuit at rest. Change it in the {(idle.Parameter.IsOfSignal ? "transient analysis" : "frequency response")}.");
        }

        if (Traces is not null && Traces.Parameter.Overlaps(X.Parameter))
        {
            throw new DomainException($"{Traces.Parameter.Name} and {X.Parameter.Name} change the same thing. Choose another parameter for one of them.");
        }

        if (Count > MaxPoints)
        {
            throw TooMany($"This one has {Count}");
        }

        X.CheckEnds(design);
    }

    /// <summary>The design at one point. Refused when the sweep does not come there.</summary>
    /// <param name="trace">Null without a second parameter.</param>
    public Design At(Design design, decimal x, decimal? trace)
    {
        if (!X.Values.Contains(x) || (Traces is null ? trace is not null : trace is null || !Traces.Values.Contains(trace.Value)))
        {
            throw new DomainException("The sweep has no such point.");
        }

        return X.Parameter.Set(Traces is null ? design : Traces.Parameter.Set(design, trace!.Value), x);
    }

    internal static DomainException TooMany(string found) =>
        new($"A sweep has at most {MaxPoints} points. {found}. Make the steps larger or the range smaller.");
}
