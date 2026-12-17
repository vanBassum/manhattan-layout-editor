using System.ComponentModel;
using Manhattan.Application.Simulation;
using Manhattan.Domain.Limits;

namespace Manhattan.Application.Limits;

/// <summary>
/// How parts stand against what they can take over all of the time that was measured. A voltage is exceeded at one moment
/// already. A continuous current and a power are exceeded when the average over a period is too much, and unknown when only
/// moments are. A peak current is only judged for pulses that the datasheet gives it for.
/// </summary>
public sealed record TransientLimits(
    [property: Description("What is exceeded, for every trace apart.")] IReadOnlyList<TransientLimitCheck> Exceeded,
    [property: Description("Of which it cannot be said in some trace, with the reason. Each limit once, for the trace with the most.")]
    IReadOnlyList<TransientLimitCheck> Unknown,
    [property: Description("What stays within its limit in every trace. Each limit once, for the trace with the most.")]
    IReadOnlyList<TransientLimitCheck> Within,
    LimitCoverage Coverage)
{
    /// <summary>More does not read.</summary>
    private const int MostToRead = 10;

    /// <summary>Without what only a graph needs.</summary>
    internal TransientLimits ToRead() => this with
    {
        Exceeded = [.. Exceeded.Select(check => check with { Stretches = [.. check.Stretches.Take(MostToRead).Select(stretch => stretch with { Points = null })] })],
    };
}

/// <param name="Reading">The reading that it is about, such as "P(Q5)". Null when there is none.</param>
public sealed record TransientLimitCheck(
    string Part,
    LimitKind Kind,
    string Unit,
    string? Reading,
    [property: Description("The most at any moment, or the average over the last period when isAverage is true. Never below 0.")] double Actual,
    [property: Description("The most that is allowed at the temperature of the trace, which is taken as that of the air.")] double Allowed,
    [property: Description("The actual value as a part of what is allowed. Null when nothing is allowed.")] double? Share,
    [property: Description("unknown: it cannot be said, for the reason. That is not the same as within.")] LimitOutcome Outcome,
    string? Reason,
    [property: Description("When there is the most, in s.")] double Seconds,
    [property: Description("The place of the trace, from 0.")] int Trace,
    bool IsAverage,
    [property: Description("How many times it is exceeded in this trace.")] int Times,
    [property: Description("When it is exceeded: the first ones, or all of them for a graph. For an average this is the period that it is of.")]
    IReadOnlyList<ExceededTime> Stretches);

/// <param name="From">In s.</param>
/// <param name="To">In s.</param>
/// <param name="Points">What the part has meanwhile. Null when nobody makes a graph of it.</param>
public sealed record ExceededTime(double From, double To, ExceededPoints? Points);

public sealed record ExceededPoints(IReadOnlyList<double> Seconds, IReadOnlyList<double> Actual);

/// <summary>One limit of a part over one trace.</summary>
internal sealed record CourseCheck(string Part, LimitKind Kind, string? Reading, LoadCourse Course, CourseVerdict Verdict);

/// <summary>Puts the traces together.</summary>
internal sealed class TransientLimitsBuilder(LimitCoverage coverage)
{
    /// <summary>With more, those that nobody can tell apart in a graph of all of it become one.</summary>
    private const int MostStretches = 300;

    private const int PointsOfStretch = 40;

    private readonly List<TransientLimitCheck> _checks = [];

    /// <param name="seconds">The steps of the trace.</param>
    /// <param name="first">The first that is looked at.</param>
    public void Add(int trace, double[] seconds, int first, IEnumerable<CourseCheck> checks) =>
        _checks.AddRange(checks.Select(check => ToCheck(trace, seconds, seconds[^1] - seconds[first], check)));

    public TransientLimits ToResult()
    {
        var limits = _checks.GroupBy(check => (check.Part, check.Kind)).ToList();
        IReadOnlyList<TransientLimitCheck> MostOf(IEnumerable<IEnumerable<TransientLimitCheck>> groups, LimitOutcome outcome) =>
        [
            .. groups.Select(group => group.Where(check => check.Outcome == outcome).MaxBy(check => check.Share ?? double.PositiveInfinity))
                .OfType<TransientLimitCheck>(),
        ];
        return new(
            [.. limits.SelectMany(limit => limit.Where(check => check.Outcome == LimitOutcome.Exceeded))],
            MostOf(limits, LimitOutcome.Unknown),
            MostOf(limits.Where(limit => limit.All(check => check.Outcome == LimitOutcome.Within)), LimitOutcome.Within),
            coverage);
    }

    private static TransientLimitCheck ToCheck(int trace, double[] seconds, double length, CourseCheck check)
    {
        var verdict = check.Verdict;
        var actual = Math.Max(0, verdict.Actual);
        return new(
            check.Part,
            check.Kind,
            LimitKinds.UnitOf(check.Kind),
            check.Reading,
            OperatingPointReadings.Short(actual),
            OperatingPointReadings.Short(verdict.Allowed),
            verdict.Allowed > 0 ? Math.Round(actual / verdict.Allowed, 4) : null,
            verdict.Outcome,
            verdict.Doubt,
            verdict.Seconds,
            trace,
            verdict.IsAverage,
            verdict.IsAverage ? 1 : verdict.Stretches.Count,
            [.. Joined(verdict.Stretches, length).Select(stretch => new ExceededTime(stretch.From, stretch.To, PointsOf(stretch)))]);

        ExceededPoints PointsOf(Stretch stretch)
        {
            if (verdict.IsAverage)
            {
                return new([stretch.From, stretch.To], [OperatingPointReadings.Short(actual), OperatingPointReadings.Short(actual)]);
            }

            var (from, to) = (Array.BinarySearch(seconds, stretch.From), Array.BinarySearch(seconds, stretch.To));
            double?[] load = [.. Enumerable.Range(from, to - from + 1).Select(k => (double?)check.Course.At(k))];
            var places = TransientSummary.Of(seconds[from..(to + 1)], [load], PointsOfStretch);
            return new([.. places.Select(k => seconds[from + k])], [.. places.Select(k => OperatingPointReadings.Short(Math.Max(0, load[k]!.Value)))]);
        }
    }

    private static IEnumerable<Stretch> Joined(IReadOnlyList<Stretch> stretches, double length)
    {
        if (stretches.Count <= MostStretches)
        {
            return stretches;
        }

        List<Stretch> joined = [];
        foreach (var stretch in stretches)
        {
            if (joined is [.., var last] && stretch.To - last.From < length / MostStretches)
            {
                joined[^1] = last with { To = stretch.To };
            }
            else
            {
                joined.Add(stretch);
            }
        }

        return joined;
    }
}
