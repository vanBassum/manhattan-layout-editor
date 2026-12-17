namespace Manhattan.Application.Simulation;

/// <summary>What a sweep measured until now, point by point.</summary>
internal sealed class SweepTable
{
    private readonly PreparedSweep _prepared;
    private readonly IReadOnlyList<SweepReading> _readings;
    private readonly Dictionary<string, double?[]> _columns;
    private readonly List<FailedPoint> _failed = [];
    private MeasurementMethod? _worst;

    public int Count { get; private set; }

    public SweepTable(PreparedSweep prepared, int total)
    {
        _prepared = prepared;
        _readings = SweepReading.Of(prepared.First);
        _columns = _readings.ToDictionary(reading => reading.Name, _ => new double?[total]);
    }

    public void Add(Measurement measured)
    {
        if (measured.Readings is not { } readings)
        {
            Skip(1, measured.Problem ?? string.Join(' ', measured.Circuit.Gaps.Select(gap => gap.Message)));
            return;
        }

        foreach (var reading in MeasuredThing.Of(readings).SelectMany(thing => thing.Readings))
        {
            if (_columns.TryGetValue(reading.Name, out var column))
            {
                column[Count] = reading.Value;
            }
        }

        if (_worst is null || PartOfAllowed(measured.Method!) > PartOfAllowed(_worst))
        {
            _worst = measured.Method;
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
        _worst);

    private static double PartOfAllowed(MeasurementMethod method) => method.Balance.Rest / method.Balance.Allowed;
}
