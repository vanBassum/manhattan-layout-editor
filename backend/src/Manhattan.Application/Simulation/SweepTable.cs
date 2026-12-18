using Manhattan.Application.Limits;
using Manhattan.Domain.Simulation;

namespace Manhattan.Application.Simulation;

/// <summary>What a sweep measured until now, point by point.</summary>
internal sealed class SweepTable
{
    private readonly PreparedSweep _prepared;
    private readonly IReadOnlyList<AvailableReading> _readings;
    private readonly Dictionary<string, double?[]> _columns;
    private readonly List<FailedPoint> _failed = [];
    private readonly SweepLimitsBuilder _limits;
    private MeasurementMethod? _worst;

    public int Count { get; private set; }

    public SweepTable(PreparedSweep prepared, IReadOnlyList<AvailableReading> readings, int total)
    {
        _prepared = prepared;
        _readings = readings;
        _columns = _readings.ToDictionary(reading => reading.Name, _ => new double?[total]);
        _limits = new(prepared.Sweep.X.Count, prepared.Limits.Coverage);
    }

    public void Add(Circuit circuit, PointResult point)
    {
        if (point.Values is not { } values)
        {
            Skip(1, point.Problem ?? "Not measured.");
            return;
        }

        foreach (var (name, column) in _columns)
        {
            column[Count] = values.GetValueOrDefault(name);
        }

        if (_worst is null || PartOfAllowed(point.Method!) > PartOfAllowed(_worst))
        {
            _worst = point.Method;
        }

        if (point.State is { } state)
        {
            _limits.Add(Count, _prepared.Limits.Check(circuit, state));
        }

        Count++;
    }

    public void Skip(int points, string reason)
    {
        _failed.AddRange(Enumerable.Range(Count, points).Select(point => new FailedPoint(point, reason)));
        Count += points;
    }

    public SweepResult ToResult() => new(
        _prepared.Version,
        SweepData.Of(_prepared.Sweep),
        _prepared.Inputs,
        SweepAxisValues.Of(_prepared.Sweep.X),
        _prepared.Sweep.Traces is { } traces ? SweepAxisValues.Of(traces) : null,
        [.. _readings.Select(reading => new SweepColumn(reading.Name, reading.Unit, _columns[reading.Name]))],
        _failed,
        _worst,
        _limits.ToResult(),
        _prepared.Design.Bench.X is { } x ? ChannelData.Of(x) : null);

    private static double PartOfAllowed(MeasurementMethod method) => method.Balance.Rest / method.Balance.Allowed;
}
