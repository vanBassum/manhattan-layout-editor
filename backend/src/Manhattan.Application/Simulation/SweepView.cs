using System.ComponentModel;
using Manhattan.Application.Limits;
using Manhattan.Domain.Designs;
using Manhattan.Domain.Simulation;

namespace Manhattan.Application.Simulation;

/// <summary>A parameter with every value that it gets.</summary>
public sealed record SweepAxisValues(string Name, string Unit, IReadOnlyList<decimal> Values)
{
    internal static SweepAxisValues Of(SweepAxis axis, Design design) =>
        new(axis.Parameter.Name, axis.Parameter.UnitIn(design.Bench), [.. axis.Values]);
}

/// <summary>How far a sweep is, and at the end what it measured.</summary>
/// <param name="Points">What was measured since the one before.</param>
internal sealed record SweepProgress(int Done, int Total, IReadOnlyList<PointResult> Points, SweepResult? Result);

/// <summary>A table of everything that was measured: a column for each reading, with a row for each point.</summary>
public sealed record SweepResult(
    int Version,
    SweepData Sweep,
    SweepAxisValues X,
    [property: Description("The second parameter. Null when there is none.")] SweepAxisValues? Traces,
    [property: Description("First all points of the first trace along x, then all of the next.")] IReadOnlyList<SweepColumn> Columns,
    [property: Description("The points without an answer that can be trusted. They are null in every column.")] IReadOnlyList<FailedPoint> Failed,
    [property: Description("With the balance of the point where the currents add up the least well. Null when no point was measured.")]
    MeasurementMethod? Method,
    [property: Description("What the parts can take, as their datasheets say, at every point. It has nothing to do with whether a point is valid.")]
    SweepLimits Limits);

/// <param name="Name">The reading, or the formula with readings.</param>
public sealed record SweepColumn(string Name, string Unit, IReadOnlyList<double?> Values);

/// <param name="Point">Its place in the columns, from 0.</param>
public sealed record FailedPoint(int Point, string Reason);
