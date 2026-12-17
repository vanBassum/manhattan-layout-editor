using Manhattan.Domain.Simulation;

namespace Manhattan.Application.Simulation;

/// <summary>What was measured of small signals until now, trace by trace.</summary>
internal sealed class AcTable(PreparedAc prepared, CutoffReference? cutoff)
{
    private readonly List<(string Reading, string? Reference)> _ratios =
        [.. prepared.Channels.Select(channel => (channel.Reading, channel.Reference)).Distinct()];

    private readonly List<AcCurves[]> _traces = [];
    private readonly List<FailedTrace> _failed = [];
    private readonly List<TraceNote> _notes = [];
    private readonly IReadOnlyList<double> _hertz = prepared.Setup.Frequencies.Values;
    private Dictionary<string, string> _units = [];
    private AcMethod? _method;

    public int Count => _traces.Count;

    public void Add(Circuit circuit, AcMeasurement measured)
    {
        if (measured.Solution is not { } solution)
        {
            Skip(measured.Problem ?? "Not measured.");
            return;
        }

        var (at, beside) = (new AcReadings(circuit, prepared.Excitation, solution.Waves), new AcReadings(circuit, prepared.Excitation, solution.Beside));
        _units = AcReadings.AvailableIn(circuit).ToDictionary(reading => reading.Name, reading => reading.Unit);
        var off = measured.AtRest!.Readings!.Transistors.Where(transistor => transistor.State == TransistorState.Off).Select(transistor => transistor.Reference).ToList();
        if (off.Count > 0)
        {
            _notes.Add(new(Count, $"{string.Join(" and ", off)} {(off.Count == 1 ? "is" : "are")} off at this operating point."));
        }

        if (_method is null || measured.Balance!.PartOfAllowed > _method.Balance.PartOfAllowed)
        {
            _method = new(solution.AtRest.Simulator, Tolerances.AtRest, measured.AtRest.Method!.Balance, measured.Balance!);
        }

        _traces.Add([.. _ratios.Select(ratio => CurvesOf(AcResponse.Of(at, beside, ratio.Reading, ratio.Reference)))]);
    }

    public void SkipRest(string reason)
    {
        for (var left = (prepared.Setup.ActiveTraces?.Count ?? 1) - Count; left > 0; left--)
        {
            Skip(reason);
        }
    }

    public AcResult ToResult() => new(
        prepared.Version,
        AcData.Of(prepared.Setup),
        prepared.Inputs,
        _hertz,
        prepared.Setup.ActiveTraces is { } traces ? SweepAxisValues.Of(traces) : null,
        [
            .. _ratios.Index().Select(ratio => new AcResponseView(
                ratio.Item.Reading, ratio.Item.Reference, UnitOf(ratio.Item), [.. _traces.Select(trace => trace[ratio.Index])])),
        ],
        _failed,
        _notes,
        cutoff,
        _method);

    /// <summary>The result with only what the channels look at, for who reads all numbers.</summary>
    public static AcResult OnlyAsked(AcResult result, IReadOnlyList<AcChannel> channels) => result with
    {
        Responses =
        [
            .. from response in result.Responses
               let asked = channels.Where(channel => (channel.Reading, channel.Reference) == (response.Reading, response.Reference))
                   .Select(channel => channel.Quantity).ToHashSet()
               select response with
               {
                   Traces =
                   [
                       .. response.Traces.Select(curves => curves with
                       {
                           Gain = asked.Contains(AcQuantity.Gain) ? curves.Gain : null,
                           Magnitude = asked.Contains(AcQuantity.Magnitude) ? curves.Magnitude : null,
                           Phase = asked.Contains(AcQuantity.Phase) ? curves.Phase : null,
                           UnwrappedPhase = asked.Contains(AcQuantity.UnwrappedPhase) ? curves.UnwrappedPhase : null,
                           GroupDelay = asked.Contains(AcQuantity.GroupDelay) ? curves.GroupDelay : null,
                       }),
                   ],
               },
        ],
    };

    private void Skip(string reason)
    {
        _failed.Add(new(Count, reason));
        _traces.Add([.. Enumerable.Repeat(AcCurves.None, _ratios.Count)]);
    }

    private AcCurves CurvesOf(AcResponse response)
    {
        var (found, problem) = cutoff is null || response.Gain is null ? (null, null) : Cutoff.Of(_hertz, response.Gain, cutoff);
        return new(
            response.Gain is { } gain ? Short(gain) : null,
            Short(response.Magnitude),
            Short(response.Phase),
            Short(response.UnwrappedPhase),
            Short(response.GroupDelay),
            found,
            problem,
            response.LargestTurn?.Warning is { } warning ? [warning] : []);
    }

    private static double?[] Short(double?[] values) =>
        Array.ConvertAll(values, value => value is { } number ? OperatingPointReadings.Short(number) : (double?)null);

    private string UnitOf((string Reading, string? Reference) ratio)
    {
        var (above, below) = (_units.GetValueOrDefault(ratio.Reading, ""), ratio.Reference is null ? null : _units.GetValueOrDefault(ratio.Reference, ""));
        return (above, below) switch
        {
            (_, null) => above,
            ("V", "A") => "Ω",
            ("A", "V") => "S",
            _ => "",
        };
    }
}
