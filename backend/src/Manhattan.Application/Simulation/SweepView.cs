using System.ComponentModel;
using Manhattan.Application.Limits;
using Manhattan.Domain.Simulation;

namespace Manhattan.Application.Simulation;

/// <summary>Everything to set a sweep with, and what it would measure.</summary>
/// <param name="Sweep">As the design has it, or a suggestion.</param>
/// <param name="Problem">Why it cannot be done with this design.</param>
/// <param name="Missing">What has to be known or done before anything can be measured, apart from what the sweep sets.</param>
/// <param name="Inputs">The same as that of a result when measuring again would give that result.</param>
/// <param name="X">Null when there is a problem.</param>
/// <param name="Channels">As the design has them, or a suggestion.</param>
public sealed record SweepSetup(
    BenchView Bench,
    LimitsView Limits,
    SweepData Sweep,
    string? Problem,
    IReadOnlyList<CircuitGap> Missing,
    string Inputs,
    SweepAxisValues? X,
    SweepAxisValues? Traces,
    IReadOnlyList<SweepOption> Options,
    IReadOnlyList<AvailableReading> Readings,
    IReadOnlyList<ChannelData> Channels);

/// <summary>A parameter with every value that it gets.</summary>
public sealed record SweepAxisValues(string Name, string Unit, IReadOnlyList<decimal> Values)
{
    internal static SweepAxisValues Of(SweepAxis axis) => new(axis.Parameter.Name, axis.Parameter.Unit, [.. axis.Values]);
}

/// <summary>How far a sweep is, and at the end what it measured.</summary>
public sealed record SweepProgress(int Done, int Total, SweepResult? Result);

/// <summary>A table of everything that was measured: a column for each reading, with a row for each point.</summary>
public sealed record SweepResult(
    int Version,
    SweepData Sweep,
    string Inputs,
    SweepAxisValues X,
    [property: Description("The second parameter. Null when there is none.")] SweepAxisValues? Traces,
    [property: Description("First all points of the first trace along x, then all of the next.")] IReadOnlyList<SweepColumn> Columns,
    [property: Description("The points without an answer that can be trusted. They are null in every column.")] IReadOnlyList<FailedPoint> Failed,
    [property: Description("With the balance of the point where the currents add up the least well. Null when no point was measured.")]
    MeasurementMethod? Method,
    [property: Description("What the parts can take, as their datasheets say, at every point. It has nothing to do with whether a point is valid.")]
    SweepLimits Limits,
    [property: Description("The reading along the horizontal axis, as the design had it: each trace has the values of its own points. Null: the parameter of the sweep.")]
    ChannelData? XAxis = null);

public sealed record SweepColumn(string Name, string Unit, IReadOnlyList<double?> Values);

/// <param name="Point">Its place in the columns, from 0.</param>
public sealed record FailedPoint(int Point, string Reason);
