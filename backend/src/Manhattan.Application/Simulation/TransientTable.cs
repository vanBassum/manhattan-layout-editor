using Manhattan.Application.Limits;
using Manhattan.Domain.Simulation;

namespace Manhattan.Application.Simulation;

/// <summary>What was measured over the time until now, trace by trace. Of every trace only the channels are kept.</summary>
/// <param name="mostPoints">Of a trace. With more steps it gets a summary.</param>
internal sealed class TransientTable(PreparedTransient prepared, int mostPoints)
{
    private readonly List<TransientTrace> _traces = [];
    private readonly List<FailedTrace> _failed = [];
    private readonly List<TraceSpectrum> _spectra = [];
    private readonly TransientLimitsBuilder? _limits = prepared.Window is null ? new(prepared.Limits.Coverage) : null;
    private TransientMethod? _method;

    public int Count => _traces.Count;

    /// <param name="verification">The same trace, calculated with smaller steps. Null when that was not asked for.</param>
    public void Add(TransientMeasurement measured, TransientAnswer? verification)
    {
        if (measured.Solution is not { } solution)
        {
            Skip(measured.Problem ?? "Not measured.");
            return;
        }

        if (_method is null || measured.Balance!.PartOfAllowed > _method.Balance.PartOfAllowed)
        {
            _method = new(solution.Simulator, Tolerances.OverTime, measured.Balance!);
        }

        var (first, last) = Asked(solution);
        var seconds = solution.Seconds[first..(last + 1)];
        double?[][] CurvesOf(TransientSolution from) =>
            [.. prepared.Readings.Select(new TransientReadings(measured.Driven, from).CurveOf)];
        var all = CurvesOf(solution);
        double?[][] curves = [.. all.Select(curve => curve[first..(last + 1)])];
        var (stricter, why) = StricterOf(verification);
        var others = stricter is null ? null : CurvesOf(stricter);
        if (prepared.Spectrum is { } spectrum)
        {
            _spectra.Add(SpectrumMeasurement.Of(
                spectrum,
                measured.Driven,
                prepared.Setup,
                prepared.Time,
                [.. prepared.Readings.Zip(all, (reading, curve) => (reading.Unit, curve))],
                solution.Seconds,
                stricter is null ? null : (stricter.Seconds, others!)));
        }

        var places = TransientSummary.Of(seconds, curves, mostPoints);
        var cycle = measured.Driven.CycleIn(prepared.Time.Stop);
        _limits?.Add(Count, solution.Seconds, first, prepared.Limits.Check(measured.Driven, solution, first));
        _traces.Add(new(
            seconds.Length,
            places.Count < seconds.Length,
            [.. places.Select(k => seconds[k])],
            [
                .. prepared.Readings.Index().Select(reading => CurveOf(
                    reading.Item.Unit,
                    seconds,
                    curves[reading.Index],
                    places,
                    cycle,
                    stricter is null ? null : AccuracyOf(reading.Item.Unit, seconds, curves[reading.Index], stricter.Seconds, others![reading.Index]))),
            ],
            why));
    }

    public void SkipRest(string reason)
    {
        for (var left = prepared.Traces - Count; left > 0; left--)
        {
            Skip(reason);
        }
    }

    public TransientResult ToResult() => new(
        prepared.Version,
        TransientData.Of(prepared.Setup),
        prepared.Inputs,
        prepared.Time,
        prepared.Setup.ActiveTraces is { } traces ? SweepAxisValues.Of(traces, prepared.Design) : null,
        [.. prepared.Readings.Select(reading => new TransientChannel(reading.Name, reading.Unit))],
        _traces,
        _failed,
        _method,
        _limits?.ToResult(),
        prepared.Spectrum is { } spectrum ? new(SpectrumData.Of(spectrum), _spectra) : null);

    private void Skip(string reason)
    {
        _failed.Add(new(Count, reason));
        _traces.Add(TransientTrace.None);
        _spectra.Add(TraceSpectrum.Without(new(reason)));
    }

    /// <summary>The first and the last step to give. Of a part that is looked at, the steps just outside are there too, as the lines go on.</summary>
    private (int First, int Last) Asked(TransientSolution solution)
    {
        var seconds = solution.Seconds;
        if (prepared.Window is not { } window)
        {
            return (prepared.FirstOf(solution), seconds.Length - 1);
        }

        var first = Math.Max(0, FirstFrom(Math.Max(window.From, prepared.Time.Start)) - 1);
        return (seconds[first] < prepared.Time.Start ? first + 1 : first, Math.Min(FirstFrom(window.To), seconds.Length - 1));

        int FirstFrom(double time)
        {
            var place = Array.BinarySearch(seconds, time);
            return place < 0 ? ~place : place;
        }
    }

    private (TransientSolution? Stricter, string? Why) StricterOf(TransientAnswer? verification)
    {
        if (verification is null)
        {
            return (null, null);
        }

        return verification.Solution is not { } solution
            ? (null, verification.Problem)
            : TransientMeasurement.WhyStopped(prepared.ToRequest(), solution) is { } why
                ? (null, $"With smaller steps it did not come to the end. {why}")
                : (solution, null);
    }

    /// <summary>Null for a current gain: where a transistor does not conduct it is a division of two errors.</summary>
    private static TransientAccuracy? AccuracyOf(string unit, double[] seconds, double?[] curve, double[] stricterSeconds, double?[] stricter) =>
        unit == "" ? null : TransientAccuracy.Of(seconds, curve, stricterSeconds, stricter, LeastOf(unit));

    private static TransientCurve CurveOf(string unit, double[] seconds, double?[] curve, IReadOnlyList<int> places, double? cycle, TransientAccuracy? accuracy)
    {
        var known = Enumerable.Range(0, curve.Length).Where(k => curve[k] is not null).ToList();
        List<string> warnings = [];
        if (accuracy is { IsPoor: true })
        {
            warnings.Add($"The error is about {Quantity.Text(accuracy.Within, unit)}, more than 1% of how far the curve goes. Use a smaller Max step.");
        }

        if (known.Count == curve.Length && NumericRinging.In(seconds, Array.ConvertAll(curve, value => value!.Value), LeastOf(unit)) is { } ringing)
        {
            warnings.Add($"From {Quantity.Text(ringing.From, "s")} to {Quantity.Text(ringing.To, "s")} it goes back and forth at every step, by up to "
                + $"{Quantity.Text(ringing.Size, unit)}. The calculation does that and not the circuit: use the method Gear.");
        }

        return new(
            [.. places.Select(k => curve[k] is { } value ? OperatingPointReadings.Short(value) : (double?)null)],
            known.Count == 0 ? null : At(known.MinBy(k => curve[k])),
            known.Count == 0 ? null : At(known.MaxBy(k => curve[k])),
            accuracy,
            WaveMeasurements.Of(seconds, curve, cycle, Math.Max(LeastOf(unit), accuracy?.Within ?? 0)),
            warnings);

        TransientExtreme At(int k) => new(OperatingPointReadings.Short(curve[k]!.Value), seconds[k]);
    }

    /// <summary>What is never an error or a movement: the simulator is not even asked for it.</summary>
    private static double LeastOf(string unit) => unit switch
    {
        "V" => Tolerances.OverTime.Volts,
        "A" => Tolerances.OverTime.Amps,
        _ => 1e-6,
    };
}
