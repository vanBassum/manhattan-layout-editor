using System.ComponentModel;
using Manhattan.Domain.Limits;

namespace Manhattan.Application.Limits;

/// <summary>Where in a sweep parts get more than they can take.</summary>
public sealed record SweepLimits(
    [property: Description("The limits that are exceeded somewhere.")] IReadOnlyList<SweepExceedance> Exceeded,
    [property: Description("The limits that are known, and of which it still cannot be said at some points. Each with the first reason.")]
    IReadOnlyList<UnknownLimit> Unknown,
    LimitCoverage Coverage)
{
    internal SweepLimits WithoutPoints() => this with
    {
        Exceeded = [.. Exceeded.Select(limit => limit with { Ranges = [.. limit.Ranges.Select(range => range with { Points = null })] })],
    };
}

/// <param name="Reading">The reading that it is about, such as "P(Q5)". Null when there is none.</param>
public sealed record SweepExceedance(
    string Part, LimitKind Kind, string Unit, string? Reading, IReadOnlyList<ExceededRange> Ranges);

/// <summary>Points after each other in one trace where a limit is exceeded, with the worst of them.</summary>
public sealed record ExceededRange(
    [property: Description("The place of the first point in the columns, from 0.")] int From,
    [property: Description("That of the last one.")] int To,
    [property: Description("That of the worst one.")] int Worst,
    double Actual,
    double Allowed,
    [property: Description("The same for every point from the first to the last. Null when only the worst was asked for.")]
    IReadOnlyList<LimitUse>? Points);

/// <summary>What a part has at a point, and what it may have there.</summary>
public sealed record LimitUse(double Actual, double Allowed);

public sealed record UnknownLimit(string Part, LimitKind Kind, string Reason);

/// <summary>Puts what was exceeded at every point together.</summary>
/// <param name="traceLength">How many points there are in a trace. A range never goes on in the next one.</param>
internal sealed class SweepLimitsBuilder(int traceLength, LimitCoverage coverage)
{
    private readonly Dictionary<(string Part, LimitKind Kind), (LimitCheck First, List<OpenRange> Ranges)> _exceeded = [];
    private readonly Dictionary<(string Part, LimitKind Kind), string> _unknown = [];

    public void Add(int point, IReadOnlyList<LimitCheck> checks)
    {
        foreach (var check in checks)
        {
            if (check.Outcome == LimitOutcome.Exceeded)
            {
                AddExceeded(point, check);
            }
            else if (check.Outcome == LimitOutcome.Unknown)
            {
                _unknown.TryAdd((check.Part, check.Kind), check.Reason!);
            }
        }
    }

    public SweepLimits ToResult() => new(
        [.. _exceeded.Values.Select(entry => new SweepExceedance(
            entry.First.Part, entry.First.Kind, entry.First.Unit, entry.First.Reading, [.. entry.Ranges.Select(range => range.ToResult())]))],
        [.. _unknown.Select(entry => new UnknownLimit(entry.Key.Part, entry.Key.Kind, entry.Value))],
        coverage);

    private void AddExceeded(int point, LimitCheck check)
    {
        if (!_exceeded.TryGetValue((check.Part, check.Kind), out var entry))
        {
            entry = _exceeded[(check.Part, check.Kind)] = (check, []);
        }

        if (entry.Ranges is not [.., var last] || last.Next != point || point % traceLength == 0)
        {
            last = new(point, []);
            entry.Ranges.Add(last);
        }

        last.Points.Add(new(check.Actual, check.Allowed));
    }

    private sealed record OpenRange(int From, List<LimitUse> Points)
    {
        public int Next => From + Points.Count;

        public ExceededRange ToResult()
        {
            // Multiplied crosswise, as what is allowed can be 0.
            var worst = Points.Aggregate((worst, point) => point.Actual * worst.Allowed > worst.Actual * point.Allowed ? point : worst);
            return new(From, Next - 1, From + Points.FindIndex(point => ReferenceEquals(point, worst)), worst.Actual, worst.Allowed, Points);
        }
    }
}
